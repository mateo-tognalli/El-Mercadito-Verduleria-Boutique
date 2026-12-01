const { app, BrowserWindow, dialog } = require('electron');
const path = require('path');
const { paths, ensureDirectories } = require('./paths');

ensureDirectories();
require('dotenv').config({ path: paths.envFile });

const cluster = require('./lan-cluster');
const mysqlEmbedded = require('./mysql-embedded');
const { bootstrapDatabase } = require('./db-bootstrap');
const { initPool, testConnection, closePool } = require('./database');
const { registerAllHandlers } = require('./ipc');

let mainWindow = null;
let isQuitting = false;

const gotTheLock = app.requestSingleInstanceLock();
if (!gotTheLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.focus();
    }
  });
}

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1320,
    height: 820,
    minWidth: 1024,
    minHeight: 700,
    title: 'El Mercadito — Sistema de Ventas',
    icon: path.join(__dirname, '..', 'renderer', 'assets', 'logo.png'),
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
    },
  });

  mainWindow.loadFile(path.join(__dirname, '..', 'renderer', 'index.html'));

  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

app.whenReady().then(async () => {
  if (!gotTheLock) return;
  try {
    // 1. Iniciar clúster LAN (levanta MySQL local, descubre o asume Master y replica)
    await cluster.start(bootstrapDatabase);

    // 2. Inicializar pool de conexiones apuntando al Master activo
    initPool();
    const dbOk = await testConnection();
    if (!dbOk) {
      throw new Error('No se pudo establecer conexión con el servidor de base de datos.');
    }

    // 3. Registrar todos los handlers IPC
    registerAllHandlers();

    // 4. Reenviar eventos de clúster y sincronización en tiempo real al Renderer
    cluster.on('master-changed', () => {
      if (mainWindow && !mainWindow.isDestroyed()) {
        mainWindow.webContents.send('cluster:estado-actualizado', cluster.getClusterStatus());
      }
    });

    cluster.on('remote-data-changed', (entity) => {
      if (mainWindow && !mainWindow.isDestroyed()) {
        mainWindow.webContents.send('cluster:datos-actualizados', entity);
      }
    });

    createWindow();
  } catch (err) {
    console.error('Error crítico al iniciar:', err);
    dialog.showErrorBox(
      'Error al iniciar El Mercadito',
      `No se pudo inicializar el sistema o la base de datos.\n\nDetalle: ${err.message}`
    );
    isQuitting = true;
    await cluster.stop();
    await mysqlEmbedded.stop();
    app.quit();
    return;
  }

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow();
    }
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});

app.on('before-quit', async (event) => {
  if (isQuitting) return;
  event.preventDefault();
  isQuitting = true;

  try {
    await cluster.stop();
    await closePool();
  } finally {
    await mysqlEmbedded.stop();
    app.quit();
  }
});