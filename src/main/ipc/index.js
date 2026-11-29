// ============================================================
// src/main/ipc/index.js
// Registra todos los handlers IPC del sistema.
// Se llama una sola vez desde main.js al arrancar la app.
// ============================================================

const { registerConfiguracionHandlers } = require('./configuracion.handlers');
const { registerAuthHandlers } = require('./auth.handlers');
const { registerClientesHandlers } = require('./clientes.handlers');
const { registerProveedoresHandlers } = require('./proveedores.handlers');
const { registerProductosHandlers } = require('./productos.handlers');
const { registerComprasHandlers } = require('./compras.handlers');
const { registerVentasHandlers } = require('./ventas.handlers');
const { registerReportesHandlers } = require('./reportes.handlers');
const { registerBackupHandlers } = require('./backup.handlers');
const { registerImpresionHandlers } = require('./impresion.handlers');

/**
 * Registra todos los handlers IPC de todos los módulos.
 */
function registerAllHandlers() {
  registerConfiguracionHandlers();
  registerAuthHandlers();
  registerClientesHandlers();
  registerProveedoresHandlers();
  registerProductosHandlers();
  registerComprasHandlers();
  registerVentasHandlers();
  registerReportesHandlers();
  registerBackupHandlers();
  registerImpresionHandlers();
}

module.exports = { registerAllHandlers };
