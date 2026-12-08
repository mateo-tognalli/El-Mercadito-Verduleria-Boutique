const { ipcMain } = require('electron');
const { query, calcularPaginacion, queryPaginada } = require('../database');
const cluster = require('../lan-cluster');
const { requireAdmin } = require('./auth.handlers');

function normalizarSoloDigitos(valor) {
  if (valor === null || valor === undefined) return '';
  return String(valor).replace(/\D/g, '');
}

function validarDatosProveedor({ telefono, cuit }) {
  const telLimpio = normalizarSoloDigitos(telefono);
  const cuitLimpio = normalizarSoloDigitos(cuit);

  if (telLimpio && (telLimpio.length < 6 || telLimpio.length > 20)) {
    throw new Error('El teléfono debe contener solo números (entre 6 y 20 dígitos).');
  }

  if (cuitLimpio && (cuitLimpio.length < 7 || cuitLimpio.length > 11)) {
    throw new Error('El CUIT/DNI debe contener entre 7 y 11 dígitos numéricos sin guiones.');
  }

  return {
    telefono: telLimpio || null,
    cuit: cuitLimpio || null,
  };
}

function registerProveedoresHandlers() {
  ipcMain.handle('proveedores:listar', async (_event, filtros = {}) => {
    const params = [];
    const conditions = [];

    if (filtros.busqueda) {
      conditions.push('(razon_social LIKE ? OR contacto LIKE ? OR telefono LIKE ? OR cuit LIKE ?)');
      const like = `%${filtros.busqueda}%`;
      params.push(like, like, like, like);
    }

    const whereClause = conditions.length > 0 ? ' WHERE ' + conditions.join(' AND ') : '';
    const paginacion = calcularPaginacion(filtros);

    if (paginacion) {
      return await queryPaginada(
        `SELECT * FROM v_proveedores${whereClause} ORDER BY razon_social ASC`,
        `SELECT COUNT(*) AS total FROM v_proveedores${whereClause}`,
        params,
        paginacion
      );
    }

    const [rows] = await query(`SELECT * FROM v_proveedores${whereClause} ORDER BY razon_social ASC`, params);
    return { items: rows, total: rows.length, pagina: 1, limite: rows.length, totalPaginas: 1 };
  });

  ipcMain.handle('proveedores:obtener', async (_event, id) => {
    const [rows] = await query('SELECT * FROM v_proveedores WHERE id = ?', [id]);
    if (rows.length === 0) throw new Error('Proveedor no encontrado.');
    return rows[0];
  });

  ipcMain.handle('proveedores:crear', async (_event, data) => {
    requireAdmin();
    const { razon_social, contacto, telefono, cuit, observaciones } = data;
    if (!razon_social || razon_social.trim() === '') {
      throw new Error('La razón social es requerida.');
    }

    const limpios = validarDatosProveedor({ telefono, cuit });

    if (limpios.cuit) {
      const [existing] = await query(
        'SELECT id FROM proveedores WHERE cuit = ? AND deleted_at IS NULL',
        [limpios.cuit]
      );
      if (existing.length > 0) {
        throw new Error(`Ya existe un proveedor activo con el CUIT/DNI "${limpios.cuit}".`);
      }
    }

    const [result] = await query(
      'INSERT INTO proveedores (razon_social, contacto, telefono, cuit, observaciones) VALUES (?, ?, ?, ?, ?)',
      [
        razon_social.trim(),
        contacto?.trim() || null,
        limpios.telefono,
        limpios.cuit,
        observaciones?.trim() || null,
      ]
    );
    cluster.notifyDataMutated('proveedores');
    return { id: result.insertId, success: true };
  });

  ipcMain.handle('proveedores:actualizar', async (_event, data) => {
    requireAdmin();
    const { id, razon_social, contacto, telefono, cuit, observaciones } = data;
    if (!id) throw new Error('El ID del proveedor es requerido.');
    if (!razon_social || razon_social.trim() === '') {
      throw new Error('La razón social es requerida.');
    }

    const limpios = validarDatosProveedor({ telefono, cuit });

    if (limpios.cuit) {
      const [existing] = await query(
        'SELECT id FROM proveedores WHERE cuit = ? AND id != ? AND deleted_at IS NULL',
        [limpios.cuit, id]
      );
      if (existing.length > 0) {
        throw new Error(`Ya existe otro proveedor activo con el CUIT/DNI "${limpios.cuit}".`);
      }
    }

    const [result] = await query(
      'UPDATE proveedores SET razon_social = ?, contacto = ?, telefono = ?, cuit = ?, observaciones = ? WHERE id = ? AND deleted_at IS NULL',
      [
        razon_social.trim(),
        contacto?.trim() || null,
        limpios.telefono,
        limpios.cuit,
        observaciones?.trim() || null,
        id,
      ]
    );
    if (result.affectedRows === 0) throw new Error('Proveedor no encontrado o ya eliminado.');

    cluster.notifyDataMutated('proveedores');
    return { success: true };
  });

  ipcMain.handle('proveedores:eliminar', async (_event, id) => {
    requireAdmin();
    if (!id) throw new Error('El ID del proveedor es requerido.');

    const [productos] = await query(
      'SELECT COUNT(*) AS total FROM productos WHERE proveedor_id = ? AND deleted_at IS NULL',
      [id]
    );
    if (productos[0].total > 0) {
      throw new Error(`No se puede eliminar: tiene ${productos[0].total} producto(s) activo(s) asociado(s).`);
    }

    const [result] = await query(
      'UPDATE proveedores SET deleted_at = NOW() WHERE id = ? AND deleted_at IS NULL',
      [id]
    );
    if (result.affectedRows === 0) throw new Error('Proveedor no encontrado o ya eliminado.');

    cluster.notifyDataMutated('proveedores');
    return { success: true };
  });
}

module.exports = { registerProveedoresHandlers };