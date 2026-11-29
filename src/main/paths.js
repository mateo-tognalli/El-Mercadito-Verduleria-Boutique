const path = require('path');
const fs = require('fs');
const { app } = require('electron');

const isPackaged = app.isPackaged;
const userDataPath = app.getPath('userData');
const rootPath = isPackaged
  ? process.resourcesPath
  : path.resolve(__dirname, '../../');

const paths = {
  userData: userDataPath,
  envFile: isPackaged
    ? path.join(userDataPath, '.env')
    : path.join(rootPath, '.env'),
  // Carpeta persistente donde se guardan las tablas de MySQL en la PC del cliente
  mysqlDataDir: path.join(userDataPath, 'mysql-data'),
  // Binarios portables de MariaDB/MySQL incluidos en el instalador
  mysqlBinDir: isPackaged
    ? path.join(rootPath, 'mysql', 'bin')
    : path.join(rootPath, 'vendor', 'mysql', 'bin'),
  // Scripts SQL y semillas de tu carpeta database/
  schemaSql: path.join(rootPath, 'database', 'schema.sql'),
  migrationScript: path.join(rootPath, 'database', 'migration-comprobantes.js'),
  seedScript: path.join(rootPath, 'database', 'seed.js'),
  productosCsv: path.join(rootPath, 'lista productos.csv'),
  // Carpetas operativas del comercio
  certsDir: path.join(userDataPath, 'certs'),
  backupsDir: path.join(userDataPath, 'backups'),
  logsDir: path.join(userDataPath, 'logs')
};

function ensureDirectories() {
  [paths.certsDir, paths.backupsDir, paths.logsDir].forEach((dir) => {
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
  });

  // Si es la primera ejecución instalado y no existe .env en AppData, crea uno por defecto
  if (isPackaged && !fs.existsSync(paths.envFile)) {
    const defaultEnv = [
      'DB_HOST=127.0.0.1',
      'DB_PORT=3307',
      'DB_USER=root',
      'DB_PASSWORD=',
      'DB_NAME=el_mercadito',
      'AFIP_ENV=testing'
    ].join('\n');
    fs.writeFileSync(paths.envFile, defaultEnv, 'utf8');
  }
}

module.exports = { paths, isPackaged, ensureDirectories };