const { registerConfiguracionHandlers } = require('./configuracion.handlers');
const { registerAuthHandlers } = require('./auth.handlers');
const { registerClientesHandlers } = require('./clientes.handlers');
const { registerProveedoresHandlers } = require('./proveedores.handlers');
const { registerProductosHandlers } = require('./productos.handlers');
const { registerComprasHandlers } = require('./compras.handlers');
const { registerVentasHandlers } = require('./ventas.handlers');
const { registerArcaHandlers } = require('./arca.handlers');
const { registerReportesHandlers } = require('./reportes.handlers');
const { registerBackupHandlers } = require('./backup.handlers');
const { registerImpresionHandlers } = require('./impresion.handlers');

function registerAllHandlers() {
  registerConfiguracionHandlers();
  registerAuthHandlers();
  registerClientesHandlers();
  registerProveedoresHandlers();
  registerProductosHandlers();
  registerComprasHandlers();
  registerVentasHandlers();
  registerArcaHandlers();
  registerReportesHandlers();
  registerBackupHandlers();
  registerImpresionHandlers();
}

module.exports = { registerAllHandlers };