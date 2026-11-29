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
  mysqlDataDir: path.join(userDataPath, 'mysql-data'),
  mysqlBinDir: isPackaged
    ? path.join(rootPath, 'mysql', 'bin')
    : path.join(rootPath, 'vendor', 'mysql', 'bin'),
  schemaSql: path.join(rootPath, 'database', 'schema.sql'),
  productosCsv: path.join(rootPath, 'lista productos.csv'),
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

  if (isPackaged && !fs.existsSync(paths.envFile)) {
    const defaultEnv = [
      'DB_HOST=127.0.0.1',
      'DB_PORT=3307',
      'DB_USER=root',
      'DB_PASSWORD=',
      'DB_NAME=el_mercadito'
    ].join('\n');
    fs.writeFileSync(paths.envFile, defaultEnv, 'utf8');
  }
}

module.exports = { paths, isPackaged, ensureDirectories };