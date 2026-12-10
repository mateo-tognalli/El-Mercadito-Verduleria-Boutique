const { ipcMain } = require('electron');
const { query, calcularPaginacion, queryPaginada } = require('../database');
const cluster = require('../lan-cluster');
const { requireAdmin } = require('./auth.handlers');

const ALICUOTAS_PERMITIDAS = new Set([0, 2.5, 5, 10.5, 21, 27]);

function normalizarNombreProducto(valor) {
  const limpio = String(valor || '').replace(/\s+/g, ' ').trim();
  if (!limpio) return '';
  return limpio.charAt(0).toLocaleUpperCase('es-AR') + limpio.slice(1);
}

function normalizarAlicuotaIva(valor) {
  if (valor === null || valor === undefined || valor === '') return 21;
  const num = Number(valor);
  if (!Number.isFinite(num) || !ALICUOTAS_PERMITIDAS.has(num)) {
    throw new Error('La alícuota de IVA seleccionada no es válida.');
  }
  return num;
}

function normalizarNumeroNoNegativo(valor, defecto = 0, max = 999999999.99, campo = 'valor') {
  if (valor === null || valor === undefined || valor === '') return defecto;
  const num = Number(valor);
  if (!Number.isFinite(num) || num < 0 || num > max) {
    throw new Error(`El campo "${campo}" debe ser un número válido mayor o igual a 0.`);
  }
  return num;
}

function validarYNormalizarProducto(data) {
  const codigoLimpio = data.codigo_barras
    ? String(data.codigo_barras).replace(/\s+/g, '').trim()
    : '';
  if (codigoLimpio.length > 50) {
    throw new Error('El código de barras no puede superar los 50 caracteres.');
  }

  const nombreNormalizado = normalizarNombreProducto(data.nombre);
  if (!nombreNormalizado) {
    throw new Error('El nombre del producto es requerido.');
  }
  if (nombreNormalizado.length < 2) {
    throw new Error('El nombre del producto debe tener al menos 2 caracteres.');
  }
  if (nombreNormalizado.length > 150) {
    throw new Error('El nombre del producto no puede superar los 150 caracteres.');
  }
  if (!/\p{L}/u.test(nombreNormalizado)) {
    throw new Error('El nombre del producto debe contener al menos una letra.');
  }

  const costo = normalizarNumeroNoNegativo(data.costo, 0, 999999999.99, 'Costo');
  const precio_venta = normalizarNumeroNoNegativo(data.precio_venta, 0, 999999999.99, 'Precio de venta');
  const alicuota_iva = normalizarAlicuotaIva(data.alicuota_iva);
  const stock = normalizarNumeroNoNegativo(data.stock, 0, 9999999.999, 'Stock actual');
  const stock_minimo = normalizarNumeroNoNegativo(data.stock_minimo, 5, 9999999.999, 'Stock mínimo');

  let proveedor_id = null;
  if (data.proveedor_id !== null && data.proveedor_id !== undefined && data.proveedor_id !== '') {
    const provNum = Number(data.proveedor_id);
    if (!Number.isInteger(provNum) || provNum <= 0) {
      throw new Error('El proveedor seleccionado no es válido.');
    }
    proveedor_id = provNum;
  }

  return {
    codigo_barras: codigoLimpio || null,
    nombre: nombreNormalizado,
    costo: Math.round(costo * 100) / 100,
    precio_venta: Math.round(precio_venta * 100) / 100,
    alicuota_iva,
    stock: Math.round(stock * 1000) / 1000,
    stock_minimo: Math.round(stock_minimo * 1000) / 1000,
    proveedor_id,
  };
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
    const limpio = validarYNormalizarProducto(data);

    if (limpio.codigo_barras) {
      const [existing] = await query(
        'SELECT id FROM productos WHERE codigo_barras = ? AND deleted_at IS NULL',
        [limpio.codigo_barras]
      );
      if (existing.length > 0) {
        throw new Error(`Ya existe un producto activo con el código "${limpio.codigo_barras}".`);
      }
    }

    const [result] = await query(
      `INSERT INTO productos (codigo_barras, nombre, costo, precio_venta, alicuota_iva, stock, stock_minimo, proveedor_id)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        limpio.codigo_barras,
        limpio.nombre,
        limpio.costo,
        limpio.precio_venta,
        limpio.alicuota_iva,
        limpio.stock,
        limpio.stock_minimo,
        limpio.proveedor_id,
      ]
    );

    cluster.notifyDataMutated('productos');
    return { id: result.insertId, success: true };
  });

  ipcMain.handle('productos:actualizar', async (_event, data) => {
    requireAdmin();
    const id = Number(data?.id);
    if (!Number.isInteger(id) || id <= 0) throw new Error('El ID del producto es requerido.');

    const limpio = validarYNormalizarProducto(data);

    if (limpio.codigo_barras) {
      const [existing] = await query(
        'SELECT id FROM productos WHERE codigo_barras = ? AND id != ? AND deleted_at IS NULL',
        [limpio.codigo_barras, id]
      );
      if (existing.length > 0) {
        throw new Error(`Ya existe otro producto activo con el código "${limpio.codigo_barras}".`);
      }
    }

    const [result] = await query(
      `UPDATE productos
       SET codigo_barras = ?, nombre = ?, costo = ?, precio_venta = ?, alicuota_iva = ?,
           stock = ?, stock_minimo = ?, proveedor_id = ?
       WHERE id = ? AND deleted_at IS NULL`,
      [
        limpio.codigo_barras,
        limpio.nombre,
        limpio.costo,
        limpio.precio_venta,
        limpio.alicuota_iva,
        limpio.stock,
        limpio.stock_minimo,
        limpio.proveedor_id,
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