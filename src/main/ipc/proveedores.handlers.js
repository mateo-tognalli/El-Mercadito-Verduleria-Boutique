const { ipcMain } = require('electron');
const { query, calcularPaginacion, queryPaginada } = require('../database');
const cluster = require('../lan-cluster');

function registerProveedoresHandlers() {
  ipcMain.handle('proveedores:listar', async (_event, filtros = {}) => {
    const params = [];
    const conditions = [];

    if (filtros.busqueda) {
      conditions.push('(razon_social LIKE ? OR contacto LIKE ? OR cuit LIKE ?)');
      const like = `%${filtros.busqueda}%`;
      params.push(like, like, like);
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
    const { razon_social, contacto, telefono, cuit, observaciones } = data;
    if (!razon_social || razon_social.trim() === '') throw new Error('La razón social es requerida.');

    const [result] = await query(
      'INSERT INTO proveedores (razon_social, contacto, telefono, cuit, observaciones) VALUES (?, ?, ?, ?, ?)',
      [razon_social.trim(), contacto || null, telefono || null, cuit || null, observaciones || null]
    );
    cluster.notifyDataMutated('proveedores');
    return { id: result.insertId, success: true };
  });

  ipcMain.handle('proveedores:actualizar', async (_event, data) => {
    const { id, razon_social, contacto, telefono, cuit, observaciones } = data;
    if (!id) throw new Error('El ID del proveedor es requerido.');
    if (!razon_social || razon_social.trim() === '') throw new Error('La razón social es requerida.');

    const [result] = await query(
      'UPDATE proveedores SET razon_social = ?, contacto = ?, telefono = ?, cuit = ?, observaciones = ? WHERE id = ? AND deleted_at IS NULL',
      [razon_social.trim(), contacto || null, telefono || null, cuit || null, observaciones || null, id]
    );
    if (result.affectedRows === 0) throw new Error('Proveedor no encontrado o ya eliminado.');

    cluster.notifyDataMutated('proveedores');
    return { success: true };
  });

  ipcMain.handle('proveedores:eliminar', async (_event, id) => {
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