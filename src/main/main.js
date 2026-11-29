// ============================================================
// src/main/main.js
// Entry point de Electron — Proceso Main.
// Inicializa carpetas persistentes, levanta MySQL embebido,
// aprovisiona la BD, inicializa el pool y registra los IPC.
// ============================================================

const { app, BrowserWindow, dialog } = require('electron');
const path = require('path');
const { paths, ensureDirectories } = require('./paths');

// 1. Garantizar carpetas en AppData y crear .env por defecto si es 1ra ejecución
ensureDirectories();

// 2. Cargar variables de entorno ANTES de importar módulos de BD o IPC
require('dotenv').config({ path: paths.envFile });

const { startEmbeddedMysql, stopEmbeddedMysql } = require('./mysql-embedded');
const { bootstrapDatabase } = require('./db-bootstrap');
const { initPool, testConnection, closePool } = require('./database');
const { registerAllHandlers } = require('./ipc');

const DB_PORT = Number(process.env.DB_PORT) || 3307;

let mainWindow = null;
let isQuitting = false;

/**
 * Crea la ventana principal de la aplicación.
 */
function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1280,
    height: 800,
    minWidth: 1024,
    minHeight: 700,
    title: 'El Mercadito — Sistema de Ventas',
    icon: path.join(__dirname, '..', '..', 'assets', 'icon.png'),
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,   // OBLIGATORIO: aísla el contexto del renderer
      nodeIntegration: false,   // OBLIGATORIO: el renderer NO accede a Node.js
      sandbox: false,           // false para que el preload pueda usar require()
    },
  });

  // Funciona tanto en desarrollo como empaquetado dentro de app.asar
  mainWindow.loadFile(path.join(__dirname, '..', 'renderer', 'index.html'));

  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

// ── CICLO DE VIDA DE LA APP ─────────────────────────────────

app.whenReady().then(async () => {
  try {
    // 1. Levantar servidor MySQL embebido (si existen binarios en vendor/mysql o resources/mysql)
    await startEmbeddedMysql(DB_PORT);
    console.log(`✔ Motor MySQL listo en puerto ${DB_PORT}.`);

    // 2. Crear la base de datos y ejecutar schema.sql automáticamente si es nueva
    await bootstrapDatabase();
    console.log('✔ Esquema de base de datos verificado.');

    // 3. Inicializar el pool de conexiones MySQL de tu aplicación
    initPool();

    // 4. Verificar la conexión del pool
    const dbOk = await testConnection();
    if (!dbOk) {
      throw new Error('No se pudo establecer conexión con el pool de MySQL.');
    }
    console.log('✔ Conexión a MySQL establecida.');

    // 5. Registrar todos los handlers IPC
    registerAllHandlers();
    console.log('✔ Handlers IPC registrados.');

    // 6. Crear la ventana principal
    createWindow();
  } catch (err) {
    console.error('✖ Error crítico al iniciar:', err);
    dialog.showErrorBox(
      'Error al iniciar El Mercadito',
      `No se pudo inicializar el sistema o la base de datos.\n\nDetalle: ${err.message}`
    );
    isQuitting = true;
    stopEmbeddedMysql(DB_PORT);
    app.quit();
    return;
  }

  // macOS: re-crear ventana al hacer click en el dock si no hay ventanas
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow();
    }
  });
});

// Windows/Linux: solicitar cierre de la app cuando se cierran todas las ventanas
app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});

// Cierre limpio y ordenado: primero cierra el pool de conexiones y luego apaga mysqld.exe
app.on('before-quit', async (event) => {
  if (isQuitting) return;

  event.preventDefault();
  isQuitting = true;

  try {
    await closePool();
    console.log('✔ Pool MySQL cerrado.');
  } catch (err) {
    console.error('Error al cerrar el pool MySQL:', err);
  } finally {
    stopEmbeddedMysql(DB_PORT);
    console.log('✔ Motor MySQL detenido.');
    app.quit();
  }
});