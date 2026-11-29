// ============================================================
// src/main/ipc/backup.handlers.js
// Handler IPC para realizar backups de la base de datos.
// Usa mysqldump embebido y guarda en la carpeta configurada
// (Google Drive) o en la carpeta local de backups por defecto.
// ============================================================

const { ipcMain } = require('electron');
const { execFile } = require('child_process');
const path = require('path');
const fs = require('fs');
const { query } = require('../database');
const { paths } = require('../paths');

/**
 * Resuelve la ruta del ejecutable mysqldump.exe:
 * 1. Variable explícita MYSQLDUMP_PATH en .env (si existe)
 * 2. Binario embebido dentro del paquete (resources/mysql/bin/mysqldump.exe)
 * 3. Comando global 'mysqldump' del sistema (entorno desarrollo)
 */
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

  // ── Ejecutar backup de la base de datos ────────────────────
  ipcMain.handle('backup:ejecutar', async () => {
    try {
      // 1. Leer la ruta de backup desde la configuración
      const [rutaRows] = await query(
        "SELECT valor FROM configuracion WHERE clave = 'ruta_backup'"
      );

      let rutaBackup = rutaRows[0]?.valor?.trim() || '';

      // Si el comercio aún no configuró Google Drive, usar carpeta local segura en AppData
      if (!rutaBackup) {
        rutaBackup = paths.backupsDir;
        if (!fs.existsSync(rutaBackup)) {
          fs.mkdirSync(rutaBackup, { recursive: true });
        }
      } else if (!fs.existsSync(rutaBackup)) {
        throw new Error(
          `La carpeta de backup configurada no existe: "${rutaBackup}". ` +
          'Verificá que Google Drive esté sincronizado o cambiá la ruta en Configuración.'
        );
      }

      // 2. Generar nombre del archivo con timestamp
      const ahora = new Date();
      const timestamp = ahora.toISOString()
        .replace(/[:.]/g, '-')
        .replace('T', '_')
        .slice(0, 19);
      const nombreArchivo = `backup_el_mercadito_${timestamp}.sql`;
      const rutaCompleta = path.join(rutaBackup, nombreArchivo);

      // 3. Obtener credenciales de la base de datos
      const dbHost = process.env.DB_HOST || '127.0.0.1';
      const dbPort = process.env.DB_PORT || '3307';
      const dbUser = process.env.DB_USER || 'root';
      const dbPassword =
        process.env.DB_PASSWORD !== undefined ? process.env.DB_PASSWORD : '';
      const dbName = process.env.DB_NAME || 'el_mercadito';

      // 4. Resolver ruta al ejecutable de mysqldump
      const mysqldumpPath = resolveMysqldumpPath();

      // 5. Ejecutar mysqldump de forma silenciosa (sin abrir ventana CMD)
      await new Promise((resolve, reject) => {
        const args = [
          `--host=${dbHost}`,
          `--port=${dbPort}`,
          `--user=${dbUser}`,
          `--result-file=${rutaCompleta}`,
          '--single-transaction',   // Backup consistente sin bloquear tablas
          '--routines',             // Incluir procedimientos almacenados
          '--triggers',             // Incluir triggers
          '--set-charset',
          dbName,
        ];

        const env = { ...process.env, MYSQL_PWD: dbPassword };

        execFile(
          mysqldumpPath,
          args,
          { env, timeout: 60000, windowsHide: true },
          (error, stdout, stderr) => {
            if (error) {
              if (fs.existsSync(rutaCompleta)) {
                fs.unlinkSync(rutaCompleta);
              }
              reject(new Error(`mysqldump falló: ${stderr || error.message}`));
              return;
            }
            resolve({ stdout, stderr });
          }
        );
      });

      // 6. Verificar que el archivo se creó
      if (!fs.existsSync(rutaCompleta)) {
        throw new Error('El archivo de backup no se generó correctamente.');
      }

      const stats = fs.statSync(rutaCompleta);
      const tamanoMB = (stats.size / (1024 * 1024)).toFixed(2);

      return {
        success: true,
        archivo: nombreArchivo,
        ruta: rutaCompleta,
        tamano: `${tamanoMB} MB`,
        fecha: ahora.toLocaleString('es-AR'),
        message: `Backup generado exitosamente: ${nombreArchivo} (${tamanoMB} MB)`,
      };
    } catch (error) {
      console.error('[backup:ejecutar]', error.message);
      throw new Error(error.message);
    }
  });

}

module.exports = { registerBackupHandlers };