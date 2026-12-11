const { ipcMain } = require('electron');
const { execFile } = require('child_process');
const path = require('path');
const fs = require('fs');
const os = require('os');
const { query } = require('../database');
const { paths } = require('../paths');
const cluster = require('../lan-cluster');
const { requireAdmin } = require('./auth.handlers');

function resolveMysqldumpPath() {
  if (process.env.MYSQLDUMP_PATH && fs.existsSync(process.env.MYSQLDUMP_PATH)) {
    return process.env.MYSQLDUMP_PATH;
  }
  const binName = process.platform === 'win32' ? 'mysqldump.exe' : 'mysqldump';
  const embeddedDump = path.join(paths.mysqlBinDir, binName);
  if (fs.existsSync(embeddedDump)) {
    return embeddedDump;
  }
  return 'mysqldump';
}

function createTempDefaultsFile(connCfg) {
  const escapedPass = String(connCfg.password || '')
    .replace(/\\/g, '\\\\')
    .replace(/"/g, '\\"');

  const content = [
    '[client]',
    `host=${connCfg.host}`,
    `port=${connCfg.port}`,
    `user=${connCfg.user}`,
    `password="${escapedPass}"`,
    ''
  ].join('\n');

  const tmpPath = path.join(
    os.tmpdir(),
    `mercadito_dump_${process.pid}_${Date.now()}.cnf`
  );
  fs.writeFileSync(tmpPath, content, { encoding: 'utf8', mode: 0o600 });
  return tmpPath;
}

function ejecutarDump(mysqldumpPath, tmpDefaultsFile, rutaCompleta, dbName, incluirRutinas = true) {
  return new Promise((resolve, reject) => {
    const args = [
      `--defaults-extra-file=${tmpDefaultsFile}`,
      '--default-character-set=utf8mb4',
      `--result-file=${rutaCompleta}`,
      '--single-transaction',
      '--no-tablespaces',
      '--column-statistics=0',
      ...(incluirRutinas ? ['--routines'] : []),
      '--triggers',
      '--set-charset',
      dbName,
    ];

    execFile(
      mysqldumpPath,
      args,
      { timeout: 60000, windowsHide: true },
      (error, stdout, stderr) => {
        if (error) {
          if (fs.existsSync(rutaCompleta)) {
            try { fs.unlinkSync(rutaCompleta); } catch { }
          }
          reject(new Error(`mysqldump falló: ${stderr || error.message}`));
          return;
        }
        resolve({ stdout, stderr });
      }
    );
  });
}

function registerBackupHandlers() {
  ipcMain.handle('backup:ejecutar', async () => {
    requireAdmin();

    const [rutaRows] = await query(
      "SELECT valor FROM configuracion WHERE clave = 'ruta_backup' LIMIT 1"
    );

    let rutaBackup = rutaRows[0]?.valor?.trim() || '';

    if (!rutaBackup) {
      rutaBackup = paths.backupsDir;
      if (!fs.existsSync(rutaBackup)) {
        fs.mkdirSync(rutaBackup, { recursive: true });
      }
    } else if (!fs.existsSync(rutaBackup)) {
      throw new Error(
        `La carpeta de backup configurada no existe: "${rutaBackup}". Verificá la ruta en Configuración.`
      );
    }

    const ahora = new Date();
    const timestamp = ahora.toISOString().replace(/[:.]/g, '-').replace('T', '_').slice(0, 19);
    const nombreArchivo = `backup_el_mercadito_${timestamp}.sql`;
    const rutaCompleta = path.join(rutaBackup, nombreArchivo);

    const connCfg = cluster.getConnectionConfig();
    const mysqldumpPath = resolveMysqldumpPath();
    const tmpDefaultsFile = createTempDefaultsFile(connCfg);

    try {
      try {
        await ejecutarDump(mysqldumpPath, tmpDefaultsFile, rutaCompleta, connCfg.database, true);
      } catch (err) {
        if (/SHOW_ROUTINE|Access denied|routines/i.test(err.message)) {
          await ejecutarDump(mysqldumpPath, tmpDefaultsFile, rutaCompleta, connCfg.database, false);
        } else {
          throw err;
        }
      }
    } finally {
      try {
        if (fs.existsSync(tmpDefaultsFile)) {
          fs.unlinkSync(tmpDefaultsFile);
        }
      } catch { }
    }

    if (!fs.existsSync(rutaCompleta)) {
      throw new Error('El archivo de backup no se generó correctamente.');
    }

    const stats = fs.statSync(rutaCompleta);
    if (stats.size === 0) {
      fs.unlinkSync(rutaCompleta);
      throw new Error('El archivo de backup resultó vacío (0 bytes).');
    }

    const tamanoMB = (stats.size / (1024 * 1024)).toFixed(2);

    return {
      success: true,
      archivo: nombreArchivo,
      ruta: rutaCompleta,
      tamano: `${tamanoMB} MB`,
      fecha: ahora.toLocaleString('es-AR'),
      message: `Backup generado exitosamente: ${nombreArchivo} (${tamanoMB} MB)`,
    };
  });
}

module.exports = { registerBackupHandlers };