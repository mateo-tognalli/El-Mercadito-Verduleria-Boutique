const { ipcMain } = require('electron');
const { query, withTransaction, calcularPaginacion, queryPaginada } = require('../database');
const cluster = require('../lan-cluster');

function registerComprasHandlers() {
  ipcMain.handle('compras:listar', async (_event, filtros = {}) => {
    const params = [];
    const conditions = [];

    if (filtros.fecha_desde) {
      conditions.push('fecha >= ?');
      params.push(filtros.fecha_desde);
    }
    if (filtros.fecha_hasta) {
      conditions.push('fecha <= ?');
      params.push(filtros.fecha_hasta + ' 23:59:59');
    }
    if (filtros.proveedor_id) {
      conditions.push('proveedor_id = ?');
      params.push(filtros.proveedor_id);
    }

    const whereClause = conditions.length > 0 ? ' WHERE ' + conditions.join(' AND ') : '';
    const paginacion = calcularPaginacion(filtros);

    if (paginacion) {
      return await queryPaginada(
        `SELECT * FROM v_compras${whereClause} ORDER BY fecha DESC`,
        `SELECT COUNT(*) AS total FROM v_compras${whereClause}`,
        params,
        paginacion
      );
    }

    const [rows] = await query(`SELECT * FROM v_compras${whereClause} ORDER BY fecha DESC`, params);
    return rows;
  });

  ipcMain.handle('compras:obtener', async (_event, id) => {
    const [cabecera] = await query('SELECT * FROM v_compras WHERE id = ?', [id]);
    if (cabecera.length === 0) throw new Error('Compra no encontrada.');

    const [detalle] = await query(
      `SELECT cd.*, p.nombre AS producto_nombre, p.codigo_barras
       FROM compras_detalle cd
       INNER JOIN productos p ON cd.producto_id = p.id
       WHERE cd.compra_id = ?`,
      [id]
    );

    return { ...cabecera[0], items: detalle };
  });

  ipcMain.handle('compras:crear', async (_event, data) => {
    const { proveedor_id, observaciones, items } = data;
    if (!proveedor_id) throw new Error('El proveedor es requerido.');
    if (!items || items.length === 0) throw new Error('Debe agregar al menos un ítem.');

    let total = 0;
    for (const item of items) {
      if (!item.producto_id) throw new Error('Cada ítem debe tener un producto.');
      if (!item.cantidad || item.cantidad <= 0) throw new Error('La cantidad debe ser mayor a 0.');
      if (item.costo_unitario === undefined || item.costo_unitario < 0) {
        throw new Error('El costo unitario debe ser mayor o igual a 0.');
      }
      total += item.cantidad * item.costo_unitario;
    }

    const result = await withTransaction(async (conn) => {
      const [cabeceraResult] = await conn.execute(
        'INSERT INTO compras (proveedor_id, total, observaciones) VALUES (?, ?, ?)',
        [proveedor_id, total, observaciones || null]
      );
      const compraId = cabeceraResult.insertId;

      for (const item of items) {
        await conn.execute(
          'INSERT INTO compras_detalle (compra_id, producto_id, cantidad, costo_unitario) VALUES (?, ?, ?, ?)',
          [compraId, item.producto_id, item.cantidad, item.costo_unitario]
        );
        await conn.execute(
          'UPDATE productos SET stock = stock + ?, costo = ? WHERE id = ?',
          [item.cantidad, item.costo_unitario, item.producto_id]
        );
      }

      return { id: compraId, total, success: true };
    });

    cluster.notifyDataMutated('productos');
    return result;
  });
}

module.exports = { registerComprasHandlers };