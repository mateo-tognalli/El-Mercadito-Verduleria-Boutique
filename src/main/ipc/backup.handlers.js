const { ipcMain } = require('electron');
const { execFile } = require('child_process');
const path = require('path');
const fs = require('fs');
const { query } = require('../database');
const { paths } = require('../paths');
const cluster = require('../lan-cluster');

function resolveMysqldumpPath() {
  if (process.env.MYSQLDUMP_PATH && fs.existsSync(process.env.MYSQLDUMP_PATH)) {
    return process.env.MYSQLDUMP_PATH;
  }
  const embeddedDump = path.join(paths.mysqlBinDir, 'mysqldump.exe');
  if (fs.existsSync(embeddedDump)) {
    return embeddedDump;
  }
  return 'mysqldump';
}

function registerBackupHandlers() {
  ipcMain.handle('backup:ejecutar', async () => {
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

    await new Promise((resolve, reject) => {
      const args = [
        `--host=${connCfg.host}`,
        `--port=${connCfg.port}`,
        `--user=${connCfg.user}`,
        '--default-character-set=utf8mb4',
        `--result-file=${rutaCompleta}`,
        '--single-transaction',
        '--no-tablespaces',
        '--routines',
        '--triggers',
        '--set-charset',
        connCfg.database,
      ];

      const env = { ...process.env, MYSQL_PWD: connCfg.password || '' };

      execFile(
        mysqldumpPath,
        args,
        { env, timeout: 60000, windowsHide: true },
        (error, stdout, stderr) => {
          if (error) {
            if (fs.existsSync(rutaCompleta)) fs.unlinkSync(rutaCompleta);
            reject(new Error(`mysqldump falló: ${stderr || error.message}`));
            return;
          }
          resolve({ stdout, stderr });
        }
      );
    });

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