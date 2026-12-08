const { ipcMain, dialog, BrowserWindow } = require('electron');
const fs = require('fs');
const { query, withTransaction } = require('../database');
const cluster = require('../lan-cluster');
const mysqlEmbedded = require('../mysql-embedded');
const { requireAdmin } = require('./auth.handlers');

const CLAVES_SENSIBLES = new Set([
  'clave_maestra_recuperacion',
  'arca_key_pem',
  'arca_access_token',
]);

function registerConfiguracionHandlers() {
  ipcMain.handle('cluster:estado', () => cluster.getClusterStatus());

  ipcMain.handle('config:obtener', async (_event, clave) => {
    const key = String(clave || '').trim();
    if (!key) return '';

    if (CLAVES_SENSIBLES.has(key)) {
      requireAdmin();
    }

    const [rows] = await query('SELECT valor FROM configuracion WHERE clave = ? LIMIT 1', [key]);
    return rows[0]?.valor ?? '';
  });

  ipcMain.handle('config:actualizar', async (_event, { clave, valor } = {}) => {
    requireAdmin();
    const key = String(clave || '').trim();
    if (!key) throw new Error('La clave de configuración es requerida.');

    await query(
      'INSERT INTO configuracion (clave, valor) VALUES (?, ?) ON DUPLICATE KEY UPDATE valor = VALUES(valor)',
      [key, valor == null ? '' : String(valor)]
    );
    cluster.notifyDataMutated('configuracion');
    return { ok: true, success: true };
  });

  ipcMain.handle('config:obtenerTodas', async () => {
    requireAdmin();
    const [rows] = await query('SELECT clave, valor FROM configuracion');
    const config = Object.fromEntries(rows.map((r) => [r.clave, r.valor ?? '']));
    return {
      ok: true,
      config,
      terminal: cluster.getClusterStatus(),
    };
  });

  ipcMain.handle('config:guardar', async (_event, entries = {}) => {
    requireAdmin();
    const items = Object.entries(entries || {});
    if (items.length === 0) return { ok: true, success: true };

    await withTransaction(async (conn) => {
      for (const [clave, valor] of items) {
        const key = String(clave || '').trim();
        if (!key) continue;
        await conn.execute(
          'INSERT INTO configuracion (clave, valor) VALUES (?, ?) ON DUPLICATE KEY UPDATE valor = VALUES(valor)',
          [key, valor == null ? '' : String(valor)]
        );
      }
    });

    cluster.notifyDataMutated('configuracion');
    return { ok: true, success: true };
  });

  ipcMain.handle('config:guardar-terminal', async (_event, { terminalName, ptoVtaArca } = {}) => {
    requireAdmin();
    const nombre = String(terminalName || '').trim();
    const ptoVta = Number(ptoVtaArca);

    if (!nombre) {
      throw new Error('El nombre de la caja/terminal es requerido.');
    }
    if (!Number.isInteger(ptoVta) || ptoVta < 1 || ptoVta > 99999) {
      throw new Error('El Punto de Venta ARCA debe ser un número entre 1 y 99999.');
    }

    cluster.updateTerminalSettings({ terminalName: nombre, ptoVtaArca: ptoVta });

    if (cluster.role === 'MASTER') {
      cluster.broadcastPacket({
        type: 'MASTER_ANNOUNCE',
        ip: cluster.getPrimaryLocalIp(),
        port: mysqlEmbedded.port,
        epoch: cluster.epoch,
        dataVersion: cluster.dataVersion,
      });
    }

    const terminal = cluster.getClusterStatus();
    cluster.emit('master-changed', cluster.getConnectionConfig());
    return { ok: true, success: true, terminal };
  });

  ipcMain.handle('config:seleccionarCarpeta', async (event) => {
    requireAdmin();
    const parentWindow = BrowserWindow.fromWebContents(event.sender);
    const { canceled, filePaths } = await dialog.showOpenDialog(parentWindow, {
      title: 'Seleccionar carpeta de Backup',
      properties: ['openDirectory', 'createDirectory'],
    });
    if (canceled || !filePaths[0]) return { ok: false, canceled: true };
    return { ok: true, folderPath: filePaths[0] };
  });

  ipcMain.handle('config:cargar-certificado-arca', async (event, { tipo } = {}) => {
    requireAdmin();
    const parentWindow = BrowserWindow.fromWebContents(event.sender);
    const ext = tipo === 'key' ? ['key', 'pem'] : ['crt', 'pem'];
    const { canceled, filePaths } = await dialog.showOpenDialog(parentWindow, {
      title: tipo === 'key' ? 'Seleccionar Clave Privada (.key)' : 'Seleccionar Certificado ARCA (.crt)',
      properties: ['openFile'],
      filters: [{ name: 'Certificados', extensions: ext }],
    });
    if (canceled || !filePaths[0]) return { ok: false, canceled: true };

    const contenido = fs.readFileSync(filePaths[0], 'utf8').replace(/\r\n/g, '\n').trim();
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
    return { ok: true, success: true };
  });
}

module.exports = { registerConfiguracionHandlers };