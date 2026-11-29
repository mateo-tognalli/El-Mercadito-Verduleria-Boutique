// ============================================================
// src/main/ipc/configuracion.handlers.js
// Handlers IPC para el módulo de Configuración del Sistema.
// Soporta inserción automática (UPSERT) de claves nuevas y
// selección de archivos/carpetas locales para modo multi-comercio.
// ============================================================

const { ipcMain, dialog } = require('electron');
const path = require('path');
const fs = require('fs');
const { query } = require('../database');
const { paths } = require('../paths');

function registerConfiguracionHandlers() {

  // ── Obtener un valor de configuración por clave ────────────
  ipcMain.handle('config:obtener', async (_event, clave) => {
    try {
      const [rows] = await query(
        'SELECT valor FROM configuracion WHERE clave = ?',
        [clave]
      );

      if (rows.length === 0) {
        return null;
      }

      return rows[0].valor;
    } catch (error) {
      console.error('[config:obtener]', error.message);
      throw new Error(`Error al obtener configuración "${clave}": ${error.message}`);
    }
  });

  // ── Obtener toda la configuración como objeto { clave: valor } ──
  ipcMain.handle('config:obtenerTodas', async () => {
    try {
      const [rows] = await query('SELECT clave, valor FROM configuracion');
      const config = {};
      for (const row of rows) {
        config[row.clave] = row.valor;
      }
      return config;
    } catch (error) {
      console.error('[config:obtenerTodas]', error.message);
      throw new Error(`Error al obtener configuraciones: ${error.message}`);
    }
  });

  // ── Actualizar o crear un valor de configuración (UPSERT) ──
  ipcMain.handle('config:actualizar', async (_event, { clave, valor }) => {
    try {
      if (!clave) {
        throw new Error('La clave de configuración es requerida.');
      }

      const valorNormalizado = valor === undefined || valor === null ? '' : String(valor);

      await query(
        `INSERT INTO configuracion (clave, valor)
         VALUES (?, ?)
         ON DUPLICATE KEY UPDATE valor = VALUES(valor)`,
        [clave, valorNormalizado]
      );

      return { success: true };
    } catch (error) {
      console.error('[config:actualizar]', error.message);
      throw new Error(`Error al actualizar configuración: ${error.message}`);
    }
  });

  // ── Seleccionar carpeta nativa (ej. carpeta de Google Drive para backups) ──
  ipcMain.handle('config:seleccionarCarpeta', async () => {
    const result = await dialog.showOpenDialog({
      title: 'Seleccionar carpeta de destino',
      properties: ['openDirectory', 'createDirectory'],
    });

    if (result.canceled || result.filePaths.length === 0) {
      return null;
    }

    return result.filePaths[0];
  });

  // ── Seleccionar y copiar logo del comercio a AppData (persistente) ──
  ipcMain.handle('config:seleccionarLogo', async () => {
    const result = await dialog.showOpenDialog({
      title: 'Seleccionar logo del comercio',
      properties: ['openFile'],
      filters: [{ name: 'Imágenes', extensions: ['png', 'jpg', 'jpeg', 'webp'] }],
    });

    if (result.canceled || result.filePaths.length === 0) {
      return null;
    }

    const origen = result.filePaths[0];
    const ext = path.extname(origen).toLowerCase();
    const destino = path.join(paths.userData, `logo-comercio${ext}`);

    fs.copyFileSync(origen, destino);

    await query(
      `INSERT INTO configuracion (clave, valor)
       VALUES ('ruta_logo', ?)
       ON DUPLICATE KEY UPDATE valor = VALUES(valor)`,
      [destino]
    );

    return destino;
  });

}

module.exports = { registerConfiguracionHandlers };