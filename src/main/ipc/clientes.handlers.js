const { ipcMain } = require('electron');
const { query, calcularPaginacion, queryPaginada } = require('../database');
const cluster = require('../lan-cluster');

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
    if (!nombre || nombre.trim() === '') throw new Error('El nombre del cliente es requerido.');

    const [result] = await query(
      'INSERT INTO clientes (nombre, telefono, direccion, cuit_dni) VALUES (?, ?, ?, ?)',
      [nombre.trim(), telefono || null, direccion || null, cuit_dni || null]
    );
    cluster.notifyDataMutated('clientes');
    return { id: result.insertId, success: true };
  });

  ipcMain.handle('clientes:actualizar', async (_event, data) => {
    const { id, nombre, telefono, direccion, cuit_dni } = data;
    if (!id) throw new Error('El ID del cliente es requerido.');
    if (!nombre || nombre.trim() === '') throw new Error('El nombre es requerido.');

    const [result] = await query(
      'UPDATE clientes SET nombre = ?, telefono = ?, direccion = ?, cuit_dni = ? WHERE id = ? AND deleted_at IS NULL',
      [nombre.trim(), telefono || null, direccion || null, cuit_dni || null, id]
    );
    if (result.affectedRows === 0) throw new Error('Cliente no encontrado o ya eliminado.');

    cluster.notifyDataMutated('clientes');
    return { success: true };
  });

  ipcMain.handle('clientes:eliminar', async (_event, id) => {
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