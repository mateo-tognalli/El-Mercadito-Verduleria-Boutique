// ============================================================
// src/main/ipc/compras.handlers.js
// Handlers IPC para el módulo de Compras (ingreso de mercadería).
// Las compras se registran dentro de una transacción MySQL
// para garantizar que el stock se actualice atómicamente.
// ============================================================

const { ipcMain } = require('electron');
const { query, getConnection, calcularPaginacion, queryPaginada } = require('../database');

function registerComprasHandlers() {

  // ── Listar compras ─────────────────────────────────────────
  ipcMain.handle('compras:listar', async (_event, filtros = {}) => {
    try {
      const params = [];
      const conditions = [];

      // Filtro por rango de fechas
      if (filtros.fecha_desde) {
        conditions.push('fecha >= ?');
        params.push(filtros.fecha_desde);
      }
      if (filtros.fecha_hasta) {
        conditions.push('fecha <= ?');
        params.push(filtros.fecha_hasta + ' 23:59:59');
      }

      // Filtro por proveedor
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
    } catch (error) {
      console.error('[compras:listar]', error.message);
      throw new Error(`Error al listar compras: ${error.message}`);
    }
  });

  // ── Obtener compra con detalle ─────────────────────────────
  ipcMain.handle('compras:obtener', async (_event, id) => {
    try {
      // Cabecera
      const [cabecera] = await query(
        'SELECT * FROM v_compras WHERE id = ?',
        [id]
      );

      if (cabecera.length === 0) {
        throw new Error('Compra no encontrada.');
      }

      // Detalle con nombre de producto
      const [detalle] = await query(
        `SELECT cd.*, p.nombre AS producto_nombre, p.codigo_barras
         FROM compras_detalle cd
         INNER JOIN productos p ON cd.producto_id = p.id
         WHERE cd.compra_id = ?`,
        [id]
      );

      return {
        ...cabecera[0],
        items: detalle,
      };
    } catch (error) {
      console.error('[compras:obtener]', error.message);
      throw new Error(error.message);
    }
  });

  // ── Crear compra (con transacción) ─────────────────────────
  // data = {
  //   proveedor_id: number,
  //   observaciones: string | null,
  //   items: [{ producto_id, cantidad, costo_unitario }]
  // }
  ipcMain.handle('compras:crear', async (_event, data) => {
    const connection = await getConnection();

    try {
      const { proveedor_id, observaciones, items } = data;

      // Validaciones
      if (!proveedor_id) throw new Error('El proveedor es requerido.');
      if (!items || items.length === 0) throw new Error('Debe agregar al menos un ítem.');

      // Calcular el total
      let total = 0;
      for (const item of items) {
        if (!item.producto_id) throw new Error('Cada ítem debe tener un producto.');
        if (!item.cantidad || item.cantidad <= 0) throw new Error('La cantidad debe ser mayor a 0.');
        if (item.costo_unitario === undefined || item.costo_unitario < 0) {
          throw new Error('El costo unitario debe ser mayor o igual a 0.');
        }
        total += item.cantidad * item.costo_unitario;
      }

      // ── TRANSACCIÓN ──────────────────────────────────────
      await connection.beginTransaction();

      // 1. Insertar la cabecera
      const [cabeceraResult] = await connection.execute(
        `INSERT INTO compras (proveedor_id, total, observaciones)
         VALUES (?, ?, ?)`,
        [proveedor_id, total, observaciones || null]
      );

      const compraId = cabeceraResult.insertId;

      // 2. Insertar los ítems y actualizar stock
      for (const item of items) {
        // Insertar detalle
        await connection.execute(
          `INSERT INTO compras_detalle (compra_id, producto_id, cantidad, costo_unitario)
           VALUES (?, ?, ?, ?)`,
          [compraId, item.producto_id, item.cantidad, item.costo_unitario]
        );

        // Sumar stock al producto
        await connection.execute(
          'UPDATE productos SET stock = stock + ? WHERE id = ?',
          [item.cantidad, item.producto_id]
        );

        // Actualizar el costo del producto (último costo de compra)
        await connection.execute(
          'UPDATE productos SET costo = ? WHERE id = ?',
          [item.costo_unitario, item.producto_id]
        );
      }

      await connection.commit();
      // ── FIN TRANSACCIÓN ──────────────────────────────────

      return { id: compraId, total, success: true };
    } catch (error) {
      await connection.rollback();
      console.error('[compras:crear]', error.message);
      throw new Error(`Error al registrar la compra: ${error.message}`);
    } finally {
      connection.release();
    }
  });

}

module.exports = { registerComprasHandlers };
