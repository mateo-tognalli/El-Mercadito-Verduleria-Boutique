// ============================================================
// src/main/ipc/clientes.handlers.js
// Handlers IPC para el CRUD de Clientes (con soft delete).
// ============================================================

const { ipcMain } = require('electron');
const { query, calcularPaginacion, queryPaginada } = require('../database');

function registerClientesHandlers() {

  // ── Listar clientes activos ────────────────────────────────
  ipcMain.handle('clientes:listar', async (_event, filtros = {}) => {
    try {
      const params = [];
      const conditions = [];

      // Filtro por búsqueda de texto (nombre, teléfono, CUIT/DNI)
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
      return rows;
    } catch (error) {
      console.error('[clientes:listar]', error.message);
      throw new Error(`Error al listar clientes: ${error.message}`);
    }
  });

  // ── Obtener cliente por ID ─────────────────────────────────
  ipcMain.handle('clientes:obtener', async (_event, id) => {
    try {
      const [rows] = await query(
        'SELECT * FROM v_clientes WHERE id = ?',
        [id]
      );

      if (rows.length === 0) {
        throw new Error('Cliente no encontrado.');
      }

      return rows[0];
    } catch (error) {
      console.error('[clientes:obtener]', error.message);
      throw new Error(error.message);
    }
  });

  // ── Crear cliente ──────────────────────────────────────────
  ipcMain.handle('clientes:crear', async (_event, data) => {
    try {
      const { nombre, telefono, direccion, cuit_dni } = data;

      if (!nombre || nombre.trim() === '') {
        throw new Error('El nombre del cliente es requerido.');
      }

      const [result] = await query(
        `INSERT INTO clientes (nombre, telefono, direccion, cuit_dni)
         VALUES (?, ?, ?, ?)`,
        [nombre.trim(), telefono || null, direccion || null, cuit_dni || null]
      );

      return { id: result.insertId, success: true };
    } catch (error) {
      console.error('[clientes:crear]', error.message);
      throw new Error(`Error al crear cliente: ${error.message}`);
    }
  });

  // ── Actualizar cliente ─────────────────────────────────────
  ipcMain.handle('clientes:actualizar', async (_event, data) => {
    try {
      const { id, nombre, telefono, direccion, cuit_dni } = data;

      if (!id) throw new Error('El ID del cliente es requerido.');
      if (!nombre || nombre.trim() === '') throw new Error('El nombre es requerido.');

      const [result] = await query(
        `UPDATE clientes
         SET nombre = ?, telefono = ?, direccion = ?, cuit_dni = ?
         WHERE id = ? AND deleted_at IS NULL`,
        [nombre.trim(), telefono || null, direccion || null, cuit_dni || null, id]
      );

      if (result.affectedRows === 0) {
        throw new Error('Cliente no encontrado o ya eliminado.');
      }

      return { success: true };
    } catch (error) {
      console.error('[clientes:actualizar]', error.message);
      throw new Error(error.message);
    }
  });

  // ── Eliminar cliente (soft delete) ─────────────────────────
  ipcMain.handle('clientes:eliminar', async (_event, id) => {
    try {
      if (!id) throw new Error('El ID del cliente es requerido.');

      const [result] = await query(
        'UPDATE clientes SET deleted_at = NOW() WHERE id = ? AND deleted_at IS NULL',
        [id]
      );

      if (result.affectedRows === 0) {
        throw new Error('Cliente no encontrado o ya eliminado.');
      }

      return { success: true };
    } catch (error) {
      console.error('[clientes:eliminar]', error.message);
      throw new Error(error.message);
    }
  });

}

module.exports = { registerClientesHandlers };
