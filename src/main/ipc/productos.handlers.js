const { ipcMain } = require('electron');
const { query, calcularPaginacion, queryPaginada } = require('../database');
const cluster = require('../lan-cluster');
const { requireAdmin } = require('./auth.handlers');

function normalizarAlicuotaIva(valor) {
  if (valor === null || valor === undefined || valor === '') return 21;
  const num = Number(valor);
  return Number.isFinite(num) && num >= 0 ? num : 21;
}

function normalizarNumeroNoNegativo(valor, defecto = 0) {
  if (valor === null || valor === undefined || valor === '') return defecto;
  const num = Number(valor);
  return Number.isFinite(num) ? Math.max(0, num) : defecto;
}

function registerProductosHandlers() {
  ipcMain.handle('productos:listar', async (_event, filtros = {}) => {
    const params = [];
    const conditions = [];

    if (filtros.busqueda) {
      conditions.push('(nombre LIKE ? OR codigo_barras LIKE ?)');
      const like = `%${filtros.busqueda}%`;
      params.push(like, like);
    }

    if (filtros.proveedor_id) {
      conditions.push('proveedor_id = ?');
      params.push(filtros.proveedor_id);
    }

    if (filtros.stock_critico) {
      conditions.push('stock <= stock_minimo');
    }

    const whereClause = conditions.length > 0 ? ' WHERE ' + conditions.join(' AND ') : '';
    const paginacion = calcularPaginacion(filtros);

    if (paginacion) {
      return await queryPaginada(
        `SELECT * FROM v_productos${whereClause} ORDER BY nombre ASC`,
        `SELECT COUNT(*) AS total FROM v_productos${whereClause}`,
        params,
        paginacion
      );
    }

    const [rows] = await query(`SELECT * FROM v_productos${whereClause} ORDER BY nombre ASC`, params);
    return { items: rows, total: rows.length, pagina: 1, limite: rows.length, totalPaginas: 1 };
  });

  ipcMain.handle('productos:obtener', async (_event, id) => {
    const [rows] = await query('SELECT * FROM v_productos WHERE id = ?', [id]);
    if (rows.length === 0) throw new Error('Producto no encontrado.');
    return rows[0];
  });

  ipcMain.handle('productos:buscar-codigo', async (_event, codigo) => {
    const limpio = String(codigo || '').trim();
    if (!limpio) throw new Error('El código de barras es requerido.');

    const [rows] = await query('SELECT * FROM v_productos WHERE codigo_barras = ? LIMIT 1', [limpio]);
    if (rows.length > 0) return rows[0];

    if (/^\d{12,13}$/.test(limpio)) {
      const alt = limpio.length === 13 && limpio.startsWith('0')
        ? limpio.slice(1)
        : limpio.length === 12
          ? `0${limpio}`
          : null;
      if (alt) {
        const [altRows] = await query('SELECT * FROM v_productos WHERE codigo_barras = ? LIMIT 1', [alt]);
        if (altRows.length > 0) return altRows[0];
      }
    }

    return null;
  });

  ipcMain.handle('productos:crear', async (_event, data) => {
    requireAdmin();
    const { codigo_barras, nombre, costo, precio_venta, alicuota_iva, stock, stock_minimo, proveedor_id } = data;
    if (!nombre || nombre.trim() === '') throw new Error('El nombre del producto es requerido.');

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
      `INSERT INTO productos (codigo_barras, nombre, costo, precio_venta, alicuota_iva, stock, stock_minimo, proveedor_id)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        codigo_barras?.trim() || null,
        nombre.trim(),
        normalizarNumeroNoNegativo(costo, 0),
        normalizarNumeroNoNegativo(precio_venta, 0),
        normalizarAlicuotaIva(alicuota_iva),
        normalizarNumeroNoNegativo(stock, 0),
        normalizarNumeroNoNegativo(stock_minimo, 5),
        proveedor_id || null,
      ]
    );

    cluster.notifyDataMutated('productos');
    return { id: result.insertId, success: true };
  });

  ipcMain.handle('productos:actualizar', async (_event, data) => {
    requireAdmin();
    const { id, codigo_barras, nombre, costo, precio_venta, alicuota_iva, stock, stock_minimo, proveedor_id } = data;
    if (!id) throw new Error('El ID del producto es requerido.');
    if (!nombre || nombre.trim() === '') throw new Error('El nombre es requerido.');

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
       SET codigo_barras = ?, nombre = ?, costo = ?, precio_venta = ?, alicuota_iva = ?,
           stock = ?, stock_minimo = ?, proveedor_id = ?
       WHERE id = ? AND deleted_at IS NULL`,
      [
        codigo_barras?.trim() || null,
        nombre.trim(),
        normalizarNumeroNoNegativo(costo, 0),
        normalizarNumeroNoNegativo(precio_venta, 0),
        normalizarAlicuotaIva(alicuota_iva),
        normalizarNumeroNoNegativo(stock, 0),
        normalizarNumeroNoNegativo(stock_minimo, 5),
        proveedor_id || null,
        id,
      ]
    );

    if (result.affectedRows === 0) throw new Error('Producto no encontrado o ya eliminado.');

    cluster.notifyDataMutated('productos');
    return { success: true };
  });

  ipcMain.handle('productos:eliminar', async (_event, id) => {
    requireAdmin();
    if (!id) throw new Error('El ID del producto es requerido.');

    const [result] = await query(
      'UPDATE productos SET deleted_at = NOW() WHERE id = ? AND deleted_at IS NULL',
      [id]
    );
    if (result.affectedRows === 0) throw new Error('Producto no encontrado o ya eliminado.');

    cluster.notifyDataMutated('productos');
    return { success: true };
  });
}

module.exports = { registerProductosHandlers };