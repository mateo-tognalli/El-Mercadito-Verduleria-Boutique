const { ipcMain } = require('electron');
const { query, calcularPaginacion, queryPaginada } = require('../database');
const cluster = require('../lan-cluster');
const { requireAdmin } = require('./auth.handlers');

function normalizarSoloDigitos(valor) {
  if (valor === null || valor === undefined) return '';
  return String(valor).replace(/\D/g, '');
}

function capitalizarNombreCompleto(valor) {
  const limpio = String(valor || '').replace(/\s+/g, ' ').trim();
  if (!limpio) return '';
  return limpio
    .toLocaleLowerCase('es-AR')
    .replace(/(^|\s)(\p{L})/gu, (_m, sep, letra) => sep + letra.toLocaleUpperCase('es-AR'));
}

function validarDatosCliente({ nombre, telefono, cuit_dni }) {
  const sinEspaciosExtra = String(nombre || '').replace(/\s+/g, ' ').trim();
  if (!sinEspaciosExtra) {
    throw new Error('El nombre del cliente es requerido.');
  }
  if (/\d/.test(sinEspaciosExtra)) {
    throw new Error('El nombre del cliente no puede contener números.');
  }

  const nombreNormalizado = capitalizarNombreCompleto(sinEspaciosExtra);
  const telLimpio = normalizarSoloDigitos(telefono);
  const cuitLimpio = normalizarSoloDigitos(cuit_dni);

  if (telLimpio && (telLimpio.length < 6 || telLimpio.length > 20)) {
    throw new Error('El teléfono debe contener solo números (entre 6 y 20 dígitos).');
  }

  if (cuitLimpio && (cuitLimpio.length < 7 || cuitLimpio.length > 11)) {
    throw new Error('El CUIT/DNI debe contener entre 7 y 11 dígitos numéricos.');
  }

  return {
    nombre: nombreNormalizado,
    telefono: telLimpio || null,
    cuit_dni: cuitLimpio || null,
  };
}

function registerClientesHandlers() {
  ipcMain.handle('clientes:listar', async (_event, filtros = {}) => {
    const params = [];
    const conditions = [];

    if (filtros.busqueda) {
      conditions.push('(nombre LIKE ? OR telefono LIKE ? OR cuit_dni LIKE ?)');
      const like = `%${filtros.busqueda}%`;
      params.push(like, like, like);
    }

    const whereClause = conditions.length > 0 ? ' WHERE ' + conditions.join(' AND ') : '';
    const paginacion = calcularPaginacion(filtros);

    if (paginacion) {
      return await queryPaginada(
        `SELECT * FROM v_clientes${whereClause} ORDER BY nombre ASC`,
        `SELECT COUNT(*) AS total FROM v_clientes${whereClause}`,
        params,
        paginacion
      );
    }

    const [rows] = await query(`SELECT * FROM v_clientes${whereClause} ORDER BY nombre ASC`, params);
    return { items: rows, total: rows.length, pagina: 1, limite: rows.length, totalPaginas: 1 };
  });

  ipcMain.handle('clientes:obtener', async (_event, id) => {
    const [rows] = await query('SELECT * FROM v_clientes WHERE id = ?', [id]);
    if (rows.length === 0) throw new Error('Cliente no encontrado.');
    return rows[0];
  });

  ipcMain.handle('clientes:crear', async (_event, data) => {
    const { nombre, telefono, direccion, cuit_dni } = data;
    const limpios = validarDatosCliente({ nombre, telefono, cuit_dni });

    const [result] = await query(
      'INSERT INTO clientes (nombre, telefono, direccion, cuit_dni) VALUES (?, ?, ?, ?)',
      [limpios.nombre, limpios.telefono, direccion?.trim() || null, limpios.cuit_dni]
    );
    cluster.notifyDataMutated('clientes');
    return { id: result.insertId, success: true };
  });

  ipcMain.handle('clientes:actualizar', async (_event, data) => {
    const { id, nombre, telefono, direccion, cuit_dni } = data;
    if (!id) throw new Error('El ID del cliente es requerido.');

    const limpios = validarDatosCliente({ nombre, telefono, cuit_dni });

    const [result] = await query(
      'UPDATE clientes SET nombre = ?, telefono = ?, direccion = ?, cuit_dni = ? WHERE id = ? AND deleted_at IS NULL',
      [limpios.nombre, limpios.telefono, direccion?.trim() || null, limpios.cuit_dni, id]
    );
    if (result.affectedRows === 0) throw new Error('Cliente no encontrado o ya eliminado.');

    cluster.notifyDataMutated('clientes');
    return { success: true };
  });

  ipcMain.handle('clientes:eliminar', async (_event, id) => {
    requireAdmin();
    if (!id) throw new Error('El ID del cliente es requerido.');

    const [result] = await query(
      'UPDATE clientes SET deleted_at = NOW() WHERE id = ? AND deleted_at IS NULL',
      [id]
    );
    if (result.affectedRows === 0) throw new Error('Cliente no encontrado o ya eliminado.');

    cluster.notifyDataMutated('clientes');
    return { success: true };
  });
}

module.exports = { registerClientesHandlers };