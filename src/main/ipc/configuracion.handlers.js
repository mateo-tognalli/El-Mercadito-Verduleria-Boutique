const { ipcMain, dialog, BrowserWindow } = require('electron');
const fs = require('fs');
const { query, withTransaction } = require('../database');
const cluster = require('../lan-cluster');

function registerConfiguracionHandlers() {
  ipcMain.handle('config:obtener', async (_event, clave) => {
    const [rows] = await query('SELECT valor FROM configuracion WHERE clave = ? LIMIT 1', [clave]);
    return rows[0]?.valor ?? '';
  });

  ipcMain.handle('config:actualizar', async (_event, { clave, valor }) => {
    await query(
      'INSERT INTO configuracion (clave, valor) VALUES (?, ?) ON DUPLICATE KEY UPDATE valor = VALUES(valor)',
      [clave, valor == null ? '' : String(valor)]
    );
    cluster.notifyDataMutated('configuracion');
    return { success: true };
  });

  ipcMain.handle('config:obtenerTodas', async () => {
    const [rows] = await query('SELECT clave, valor FROM configuracion');
    const config = Object.fromEntries(rows.map((r) => [r.clave, r.valor]));
    return {
      ok: true,
      config,
      terminal: cluster.getClusterStatus(),
    };
  });

  ipcMain.handle('config:guardar', async (_event, entries) => {
    const items = Object.entries(entries || {});
    if (items.length === 0) return { ok: true };

    await withTransaction(async (conn) => {
      for (const [clave, valor] of items) {
        await conn.execute(
          'INSERT INTO configuracion (clave, valor) VALUES (?, ?) ON DUPLICATE KEY UPDATE valor = VALUES(valor)',
          [clave, valor == null ? '' : String(valor)]
        );
      }
    });

    cluster.notifyDataMutated('configuracion');
    return { ok: true };
  });

  ipcMain.handle('config:guardar-terminal', async (_event, { terminalName, ptoVtaArca }) => {
    cluster.updateTerminalSettings({ terminalName, ptoVtaArca });
    return { ok: true, terminal: cluster.getClusterStatus() };
  });

  ipcMain.handle('config:seleccionarCarpeta', async (event) => {
    const parentWindow = BrowserWindow.fromWebContents(event.sender);
    const { canceled, filePaths } = await dialog.showOpenDialog(parentWindow, {
      title: 'Seleccionar carpeta de Backup',
      properties: ['openDirectory'],
    });
    if (canceled || !filePaths[0]) return { ok: false, canceled: true };
    return { ok: true, folderPath: filePaths[0] };
  });

  ipcMain.handle('config:cargar-certificado-arca', async (event, { tipo }) => {
    const parentWindow = BrowserWindow.fromWebContents(event.sender);
    const ext = tipo === 'key' ? ['key', 'pem'] : ['crt', 'pem'];
    const { canceled, filePaths } = await dialog.showOpenDialog(parentWindow, {
      title: tipo === 'key' ? 'Seleccionar Clave Privada (.key)' : 'Seleccionar Certificado ARCA (.crt)',
      properties: ['openFile'],
      filters: [{ name: 'Certificados', extensions: ext }],
    });
    if (canceled || !filePaths[0]) return { ok: false, canceled: true };

    const contenido = fs.readFileSync(filePaths[0], 'utf8').trim();
    if (tipo === 'key' && !contenido.includes('PRIVATE KEY-----')) {
      throw new Error('El archivo seleccionado no contiene una clave privada PEM válida.');
    }
    if (tipo !== 'key' && !contenido.includes('BEGIN CERTIFICATE-----')) {
      throw new Error('El archivo seleccionado no contiene un certificado X.509 PEM válido.');
    }

    const claveDb = tipo === 'key' ? 'arca_key_pem' : 'arca_cert_pem';
    await query(
      'INSERT INTO configuracion (clave, valor) VALUES (?, ?) ON DUPLICATE KEY UPDATE valor = VALUES(valor)',
      [claveDb, contenido]
    );
    cluster.notifyDataMutated('configuracion');
    return { ok: true };
  });

  ipcMain.handle('cluster:estado', () => cluster.getClusterStatus());
}

module.exports = { registerConfiguracionHandlers };