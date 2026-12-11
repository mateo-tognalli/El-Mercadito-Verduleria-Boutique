const { ipcMain } = require('electron');
const crypto = require('crypto');
const { query, withTransaction, calcularPaginacion, queryPaginada } = require('../database');
const cluster = require('../lan-cluster');
const { requireAdmin } = require('./auth.handlers');

function registerComprasHandlers() {
  ipcMain.handle('compras:listar', async (_event, filtros = {}) => {
    requireAdmin();
    const params = [];
    const conditions = [];

    if (filtros.fecha_desde) {
      conditions.push('fecha >= ?');
      params.push(`${filtros.fecha_desde} 00:00:00`);
    }
    if (filtros.fecha_hasta) {
      conditions.push('fecha <= ?');
      params.push(`${filtros.fecha_hasta} 23:59:59`);
    }
    if (filtros.proveedor_id) {
      conditions.push('proveedor_id = ?');
      params.push(filtros.proveedor_id);
    }

    const whereClause = conditions.length > 0 ? ' WHERE ' + conditions.join(' AND ') : '';
    const paginacion = calcularPaginacion(filtros);

    if (paginacion) {
      return await queryPaginada(
        `SELECT * FROM v_compras${whereClause} ORDER BY fecha DESC, id DESC`,
        `SELECT COUNT(*) AS total FROM v_compras${whereClause}`,
        params,
        paginacion
      );
    }

    const [rows] = await query(`SELECT * FROM v_compras${whereClause} ORDER BY fecha DESC, id DESC`, params);
    return { items: rows, total: rows.length, pagina: 1, limite: rows.length, totalPaginas: 1 };
  });

  ipcMain.handle('compras:obtener', async (_event, id) => {
    requireAdmin();
    const [cabecera] = await query('SELECT * FROM v_compras WHERE id = ?', [id]);
    if (cabecera.length === 0) throw new Error('Compra no encontrada.');

    const [detalle] = await query(
      `SELECT cd.*,
              ROUND(cd.cantidad * cd.costo_unitario, 2) AS subtotal,
              p.nombre AS producto_nombre,
              p.codigo_barras
       FROM compras_detalle cd
       INNER JOIN productos p ON cd.producto_id = p.id
       WHERE cd.compra_id = ?`,
      [id]
    );

    return { ...cabecera[0], items: detalle };
  });

  ipcMain.handle('compras:crear', async (_event, data) => {
    requireAdmin();
    const { uuid_operacion, proveedor_id, observaciones, items } = data;
    if (!proveedor_id) throw new Error('El proveedor es requerido.');
    if (!Array.isArray(items) || items.length === 0) throw new Error('Debe agregar al menos un ítem.');

    let total = 0;
    for (const item of items) {
      if (!item.producto_id) throw new Error('Cada ítem debe tener un producto.');
      if (!item.cantidad || Number(item.cantidad) <= 0) throw new Error('La cantidad debe ser mayor a 0.');
      if (item.costo_unitario === undefined || Number(item.costo_unitario) < 0) {
        throw new Error('El costo unitario debe ser mayor o igual a 0.');
      }
      total += Number(item.cantidad) * Number(item.costo_unitario);
    }
    total = Math.round((total + Number.EPSILON) * 100) / 100;

    const opUuid = uuid_operacion || crypto.randomUUID();
    const terminalId = cluster.nodeIdentity.terminalName;
    const sortedItems = [...items].sort((a, b) => Number(a.producto_id) - Number(b.producto_id));

    let result;
    try {
      result = await withTransaction(async (conn) => {
        const [existing] = await conn.query(
          'SELECT id, total FROM compras WHERE uuid_operacion = ? LIMIT 1',
          [opUuid]
        );
        if (existing.length > 0) {
          return { id: existing[0].id, total: Number(existing[0].total), success: true, duplicadoEvitado: true };
        }

        const [provRows] = await conn.query(
          'SELECT id, deleted_at FROM proveedores WHERE id = ? LIMIT 1',
          [proveedor_id]
        );
        if (!provRows[0] || provRows[0].deleted_at) {
          throw new Error('El proveedor seleccionado no existe o fue eliminado.');
        }

        for (const item of sortedItems) {
          const [prodRows] = await conn.query(
            'SELECT id, deleted_at FROM productos WHERE id = ? FOR UPDATE',
            [item.producto_id]
          );
          if (!prodRows[0] || prodRows[0].deleted_at) {
            throw new Error(`El producto #${item.producto_id} no existe o fue eliminado.`);
          }
        }

        const [cabeceraResult] = await conn.execute(
          'INSERT INTO compras (uuid_operacion, terminal_id, proveedor_id, total, observaciones) VALUES (?, ?, ?, ?, ?)',
          [opUuid, terminalId, proveedor_id, total, observaciones || null]
        );
        const compraId = cabeceraResult.insertId;

        for (const item of sortedItems) {
          await conn.execute(
            'INSERT INTO compras_detalle (compra_id, producto_id, cantidad, costo_unitario) VALUES (?, ?, ?, ?)',
            [compraId, item.producto_id, Number(item.cantidad), Number(item.costo_unitario)]
          );
          await conn.execute(
            'UPDATE productos SET stock = stock + ?, costo = ? WHERE id = ?',
            [Number(item.cantidad), Number(item.costo_unitario), item.producto_id]
          );
        }

        return { id: compraId, total, success: true };
      });
    } catch (err) {
      if (err?.code === 'ER_DUP_ENTRY') {
        const [existing] = await query(
          'SELECT id, total FROM compras WHERE uuid_operacion = ? LIMIT 1',
          [opUuid]
        );
        if (existing.length > 0) {
          return { id: existing[0].id, total: Number(existing[0].total), success: true, duplicadoEvitado: true };
        }
      }
      throw err;
    }

    cluster.notifyDataMutated('compras');
    cluster.notifyDataMutated('productos');
    return result;
  });
}

module.exports = { registerComprasHandlers };