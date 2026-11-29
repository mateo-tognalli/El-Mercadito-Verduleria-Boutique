// ============================================================
// src/main/ipc/proveedores.handlers.js
// Handlers IPC para el CRUD de Proveedores (con soft delete).
// ============================================================

const { ipcMain } = require('electron');
const { query, calcularPaginacion, queryPaginada } = require('../database');

function registerProveedoresHandlers() {

  // ── Listar proveedores activos ─────────────────────────────
  ipcMain.handle('proveedores:listar', async (_event, filtros = {}) => {
    try {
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
      return rows;
    } catch (error) {
      console.error('[proveedores:listar]', error.message);
      throw new Error(`Error al listar proveedores: ${error.message}`);
    }
  });

  // ── Obtener proveedor por ID ───────────────────────────────
  ipcMain.handle('proveedores:obtener', async (_event, id) => {
    try {
      const [rows] = await query(
        'SELECT * FROM v_proveedores WHERE id = ?',
        [id]
      );

      if (rows.length === 0) {
        throw new Error('Proveedor no encontrado.');
      }

      return rows[0];
    } catch (error) {
      console.error('[proveedores:obtener]', error.message);
      throw new Error(error.message);
    }
  });

  // ── Crear proveedor ────────────────────────────────────────
  ipcMain.handle('proveedores:crear', async (_event, data) => {
    try {
      const { razon_social, contacto, telefono, cuit, observaciones } = data;

      if (!razon_social || razon_social.trim() === '') {
        throw new Error('La razón social del proveedor es requerida.');
      }

      const [result] = await query(
        `INSERT INTO proveedores (razon_social, contacto, telefono, cuit, observaciones)
         VALUES (?, ?, ?, ?, ?)`,
        [razon_social.trim(), contacto || null, telefono || null, cuit || null, observaciones || null]
      );

      return { id: result.insertId, success: true };
    } catch (error) {
      console.error('[proveedores:crear]', error.message);
      throw new Error(`Error al crear proveedor: ${error.message}`);
    }
  });

  // ── Actualizar proveedor ───────────────────────────────────
  ipcMain.handle('proveedores:actualizar', async (_event, data) => {
    try {
      const { id, razon_social, contacto, telefono, cuit, observaciones } = data;

      if (!id) throw new Error('El ID del proveedor es requerido.');
      if (!razon_social || razon_social.trim() === '') throw new Error('La razón social es requerida.');

      const [result] = await query(
        `UPDATE proveedores
         SET razon_social = ?, contacto = ?, telefono = ?, cuit = ?, observaciones = ?
         WHERE id = ? AND deleted_at IS NULL`,
        [razon_social.trim(), contacto || null, telefono || null, cuit || null, observaciones || null, id]
      );

      if (result.affectedRows === 0) {
        throw new Error('Proveedor no encontrado o ya eliminado.');
      }

      return { success: true };
    } catch (error) {
      console.error('[proveedores:actualizar]', error.message);
      throw new Error(error.message);
    }
  });

  // ── Eliminar proveedor (soft delete) ───────────────────────
  ipcMain.handle('proveedores:eliminar', async (_event, id) => {
    try {
      if (!id) throw new Error('El ID del proveedor es requerido.');

      // Verificar que no tenga productos activos asociados
      const [productos] = await query(
        'SELECT COUNT(*) AS total FROM productos WHERE proveedor_id = ? AND deleted_at IS NULL',
        [id]
      );

      if (productos[0].total > 0) {
        throw new Error(
          `No se puede eliminar: el proveedor tiene ${productos[0].total} producto(s) activo(s) asociado(s).`
        );
      }

      const [result] = await query(
        'UPDATE proveedores SET deleted_at = NOW() WHERE id = ? AND deleted_at IS NULL',
        [id]
      );

      if (result.affectedRows === 0) {
        throw new Error('Proveedor no encontrado o ya eliminado.');
      }

      return { success: true };
    } catch (error) {
      console.error('[proveedores:eliminar]', error.message);
      throw new Error(error.message);
    }
  });

}

module.exports = { registerProveedoresHandlers };
