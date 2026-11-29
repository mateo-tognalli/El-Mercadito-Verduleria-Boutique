// ============================================================
// src/main/ipc/productos.handlers.js
// Handlers IPC para el CRUD de Productos (con soft delete).
// Incluye búsqueda por código de barras para lector físico.
// ============================================================

const { ipcMain } = require('electron');
const { query, calcularPaginacion, queryPaginada } = require('../database');

function registerProductosHandlers() {

  // ── Listar productos activos ───────────────────────────────
  ipcMain.handle('productos:listar', async (_event, filtros = {}) => {
    try {
      const params = [];
      const conditions = [];

      // Filtro por búsqueda de texto (nombre, código de barras)
      if (filtros.busqueda) {
        conditions.push('(nombre LIKE ? OR codigo_barras LIKE ?)');
        const like = `%${filtros.busqueda}%`;
        params.push(like, like);
      }

      // Filtro por proveedor
      if (filtros.proveedor_id) {
        conditions.push('proveedor_id = ?');
        params.push(filtros.proveedor_id);
      }

      // Filtro por stock crítico
      if (filtros.stock_critico) {
        conditions.push('stock <= stock_minimo');
      }

      const whereClause = conditions.length > 0 ? ' WHERE ' + conditions.join(' AND ') : '';
      const paginacion = calcularPaginacion(filtros);

      // Con pagina/limite: devuelve { items, total, pagina, limite, totalPaginas }
      if (paginacion) {
        return await queryPaginada(
          `SELECT * FROM v_productos${whereClause} ORDER BY nombre ASC`,
          `SELECT COUNT(*) AS total FROM v_productos${whereClause}`,
          params,
          paginacion
        );
      }

      // Sin pagina/limite: devuelve el arreglo completo (compatibilidad con selects)
      const [rows] = await query(`SELECT * FROM v_productos${whereClause} ORDER BY nombre ASC`, params);
      return rows;
    } catch (error) {
      console.error('[productos:listar]', error.message);
      throw new Error(`Error al listar productos: ${error.message}`);
    }
  });

  // ── Obtener producto por ID ────────────────────────────────
  ipcMain.handle('productos:obtener', async (_event, id) => {
    try {
      const [rows] = await query(
        'SELECT * FROM v_productos WHERE id = ?',
        [id]
      );

      if (rows.length === 0) {
        throw new Error('Producto no encontrado.');
      }

      return rows[0];
    } catch (error) {
      console.error('[productos:obtener]', error.message);
      throw new Error(error.message);
    }
  });

  // ── Buscar producto por código de barras / SKU ─────────────
  // Este handler es el que usa el lector de código de barras.
  // El frontend captura el input del lector (eventos de teclado
  // rápidos terminados en Enter) y envía el código aquí.
  ipcMain.handle('productos:buscar-codigo', async (_event, codigo) => {
    try {
      if (!codigo || codigo.trim() === '') {
        throw new Error('El código de barras es requerido.');
      }

      const [rows] = await query(
        'SELECT * FROM v_productos WHERE codigo_barras = ?',
        [codigo.trim()]
      );

      if (rows.length === 0) {
        return null; // No encontrado (el frontend decide qué hacer)
      }

      return rows[0];
    } catch (error) {
      console.error('[productos:buscar-codigo]', error.message);
      throw new Error(error.message);
    }
  });

  // ── Crear producto ─────────────────────────────────────────
  ipcMain.handle('productos:crear', async (_event, data) => {
    try {
      const { codigo_barras, nombre, costo, precio_venta, stock, stock_minimo, proveedor_id } = data;

      if (!nombre || nombre.trim() === '') {
        throw new Error('El nombre del producto es requerido.');
      }

      // Verificar código de barras único (si se proporcionó)
      if (codigo_barras && codigo_barras.trim() !== '') {
        const [existing] = await query(
          'SELECT id FROM productos WHERE codigo_barras = ? AND deleted_at IS NULL',
          [codigo_barras.trim()]
        );
        if (existing.length > 0) {
          throw new Error(`Ya existe un producto activo con el código "${codigo_barras}".`);
        }
      }

      const [result] = await query(
        `INSERT INTO productos (codigo_barras, nombre, costo, precio_venta, stock, stock_minimo, proveedor_id)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [
          codigo_barras?.trim() || null,
          nombre.trim(),
          parseFloat(costo) || 0,
          parseFloat(precio_venta) || 0,
          parseFloat(stock) || 0,
          parseFloat(stock_minimo) || 5,
          proveedor_id || null,
        ]
      );

      return { id: result.insertId, success: true };
    } catch (error) {
      console.error('[productos:crear]', error.message);
      throw new Error(error.message);
    }
  });

  // ── Actualizar producto ────────────────────────────────────
  ipcMain.handle('productos:actualizar', async (_event, data) => {
    try {
      const { id, codigo_barras, nombre, costo, precio_venta, stock, stock_minimo, proveedor_id } = data;

      if (!id) throw new Error('El ID del producto es requerido.');
      if (!nombre || nombre.trim() === '') throw new Error('El nombre es requerido.');

      // Verificar código de barras único (excluyendo el producto actual)
      if (codigo_barras && codigo_barras.trim() !== '') {
        const [existing] = await query(
          'SELECT id FROM productos WHERE codigo_barras = ? AND id != ? AND deleted_at IS NULL',
          [codigo_barras.trim(), id]
        );
        if (existing.length > 0) {
          throw new Error(`Ya existe otro producto activo con el código "${codigo_barras}".`);
        }
      }

      const [result] = await query(
        `UPDATE productos
         SET codigo_barras = ?, nombre = ?, costo = ?, precio_venta = ?,
             stock = ?, stock_minimo = ?, proveedor_id = ?
         WHERE id = ? AND deleted_at IS NULL`,
        [
          codigo_barras?.trim() || null,
          nombre.trim(),
          parseFloat(costo) || 0,
          parseFloat(precio_venta) || 0,
          parseFloat(stock) || 0,
          parseFloat(stock_minimo) || 5,
          proveedor_id || null,
          id,
        ]
      );

      if (result.affectedRows === 0) {
        throw new Error('Producto no encontrado o ya eliminado.');
      }

      return { success: true };
    } catch (error) {
      console.error('[productos:actualizar]', error.message);
      throw new Error(error.message);
    }
  });

  // ── Eliminar producto (soft delete) ────────────────────────
  ipcMain.handle('productos:eliminar', async (_event, id) => {
    try {
      if (!id) throw new Error('El ID del producto es requerido.');

      const [result] = await query(
        'UPDATE productos SET deleted_at = NOW() WHERE id = ? AND deleted_at IS NULL',
        [id]
      );

      if (result.affectedRows === 0) {
        throw new Error('Producto no encontrado o ya eliminado.');
      }

      return { success: true };
    } catch (error) {
      console.error('[productos:eliminar]', error.message);
      throw new Error(error.message);
    }
  });

}

module.exports = { registerProductosHandlers };
