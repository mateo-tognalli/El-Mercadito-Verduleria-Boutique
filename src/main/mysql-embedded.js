const { spawn, execFile, execFileSync } = require('child_process');
const path = require('path');
const fs = require('fs');
const net = require('net');
const mysql = require('mysql2/promise');
const { paths } = require('./paths');

class MySQLEmbeddedManager {
  constructor() {
    this.process = null;
    this.port = Number(process.env.DB_PORT) || 3307;
    this.rootUser = 'root';
    this.rootPassword = '';
    this.lanUser = 'mercadito_lan';
    this.lanPassword = 'MercaditoLAN_2026!Secure';

    const rawDbName = String(process.env.DB_NAME || 'el_mercadito').trim();
    this.dbName = /^[a-zA-Z0-9_]+$/.test(rawDbName) ? rawDbName : 'el_mercadito';

    this.isRunning = false;

    this.binDir = paths.mysqlBinDir;
    this.baseDir = path.dirname(this.binDir);
    this.mysqldPath = path.join(
      this.binDir,
      process.platform === 'win32' ? 'mysqld.exe' : 'mysqld'
    );
    this.dataDir = paths.mysqlDataDir;
  }

  async isPortOpen(port, host = '127.0.0.1') {
    return new Promise((resolve) => {
      const socket = new net.Socket();
      socket.setTimeout(500);
      socket.once('connect', () => {
        socket.destroy();
        resolve(true);
      });
      socket.once('timeout', () => {
        socket.destroy();
        resolve(false);
      });
      socket.once('error', () => {
        socket.destroy();
        resolve(false);
      });
      socket.connect(port, host);
    });
  }

  ensureWindowsFirewallRule() {
    if (process.platform !== 'win32') return;
    const ensureRule = (ruleName, protocol, port) => {
      execFile(
        'netsh',
        ['advfirewall', 'firewall', 'show', 'rule', `name=${ruleName}`],
        (err) => {
          if (err) {
            execFile(
              'netsh',
              [
                'advfirewall', 'firewall', 'add', 'rule',
                `name=${ruleName}`,
                'dir=in',
                'action=allow',
                `protocol=${protocol}`,
                `localport=${port}`
              ],
              () => { }
            );
          }
        }
      );
    };

    ensureRule('ElMercadito_MySQL_LAN', 'TCP', this.port);
    ensureRule('ElMercadito_Cluster_UDP', 'UDP', 41234);
  }

  killOrphanProcess() {
    if (process.platform !== 'win32') return;
    try {
      const escapedPath = this.mysqldPath.replace(/'/g, "''");
      execFileSync(
        'powershell',
        [
          '-NoProfile',
          '-Command',
          `Get-CimInstance Win32_Process -Filter "Name = 'mysqld.exe'" | Where-Object { $_.ExecutablePath -eq '${escapedPath}' } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force }`
        ],
        { windowsHide: true, stdio: 'ignore' }
      );
    } catch { }
  }

  createBootstrapInitFile() {
    const initSqlPath = path.join(paths.userData, 'mysql-bootstrap-init.sql');
    const escapedPass = this.lanPassword.replace(/'/g, "''");
    const sql = [
      "CREATE USER IF NOT EXISTS 'root'@'127.0.0.1' IDENTIFIED BY '';",
      "GRANT ALL PRIVILEGES ON *.* TO 'root'@'127.0.0.1' WITH GRANT OPTION;",
      `CREATE DATABASE IF NOT EXISTS \`${this.dbName}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;`,
      `CREATE USER IF NOT EXISTS '${this.lanUser}'@'%' IDENTIFIED BY '${escapedPass}';`,
      `ALTER USER '${this.lanUser}'@'%' IDENTIFIED BY '${escapedPass}';`,
      `GRANT ALL PRIVILEGES ON \`${this.dbName}\`.* TO '${this.lanUser}'@'%' WITH GRANT OPTION;`,
      `GRANT PROCESS ON *.* TO '${this.lanUser}'@'%';`,
      'FLUSH PRIVILEGES;'
    ].join('\n');
    fs.writeFileSync(initSqlPath, sql, 'utf8');
    return initSqlPath;
  }

  async initializeDataDir() {
    const mysqlSystemDir = path.join(this.dataDir, 'mysql');
    if (fs.existsSync(mysqlSystemDir)) return false;

    this.killOrphanProcess();

    if (fs.existsSync(this.dataDir)) {
      fs.rmSync(this.dataDir, { recursive: true, force: true });
    }
    fs.mkdirSync(this.dataDir, { recursive: true });

    await new Promise((resolve, reject) => {
      let stderrOutput = '';
      const initProc = spawn(
        this.mysqldPath,
        [
          '--initialize-insecure',
          `--basedir=${this.baseDir}`,
          `--datadir=${this.dataDir}`
        ],
        { windowsHide: true, stdio: ['ignore', 'ignore', 'pipe'] }
      );
      initProc.stderr.on('data', (chunk) => {
        stderrOutput += chunk.toString();
      });
      initProc.on('error', reject);
      initProc.on('exit', (code) => {
        if (code === 0) resolve();
        else reject(new Error(`mysqld --initialize-insecure falló (código ${code}): ${stderrOutput.trim()}`));
      });
    });

    return true;
  }

  async start() {
    if (this.port === 3306) {
      this.port = 3307;
    }

    if (this.isRunning && (await this.isPortOpen(this.port))) {
      return { host: '127.0.0.1', port: this.port };
    }

    if (!this.process && (await this.isPortOpen(this.port))) {
      try {
        await this.configureLanPrivileges();
        this.isRunning = true;
        this.ensureWindowsFirewallRule();
        return { host: '127.0.0.1', port: this.port };
      } catch {
        // Si quedó un mysqld.exe propio colgado tras un cierre abrupto, liberarlo antes de reintentar
        this.killOrphanProcess();
        await new Promise((r) => setTimeout(r, 400));
      }
    }

    while (await this.isPortOpen(this.port)) {
      try {
        await this.configureLanPrivileges();
        this.isRunning = true;
        this.ensureWindowsFirewallRule();
        return { host: '127.0.0.1', port: this.port };
      } catch {
        this.port += 1;
      }
    }

    if (!fs.existsSync(this.mysqldPath)) {
      throw new Error(`Binario de MySQL no encontrado en: ${this.mysqldPath}`);
    }

    await this.initializeDataDir();
    this.ensureWindowsFirewallRule();
    const initSqlPath = this.createBootstrapInitFile();

    const args = [
      `--basedir=${this.baseDir}`,
      `--datadir=${this.dataDir}`,
      `--port=${this.port}`,
      '--bind-address=0.0.0.0',
      '--character-set-server=utf8mb4',
      '--collation-server=utf8mb4_unicode_ci',
      '--default-time-zone=-03:00',
      '--max-connections=150',
      '--innodb-flush-log-at-trx-commit=1',
      '--skip-name-resolve',
      `--init-file=${initSqlPath}`
    ];

    let earlyExitError = null;
    let stderrLogs = '';

    this.process = spawn(this.mysqldPath, args, {
      stdio: ['ignore', 'ignore', 'pipe'],
      windowsHide: true
    });

    this.process.stderr.on('data', (chunk) => {
      stderrLogs += chunk.toString();
      if (stderrLogs.length > 3000) {
        stderrLogs = stderrLogs.slice(-3000);
      }
    });

    this.process.on('error', (err) => {
      earlyExitError = err;
    });

    this.process.on('exit', (code) => {
      this.isRunning = false;
      this.process = null;
      if (code !== 0 && code !== null) {
        earlyExitError = new Error(
          `mysqld.exe se cerró con código ${code}.\nDetalle: ${stderrLogs.trim() || 'Sin salida de error'}`
        );
      }
    });

    const maxWaitMs = 35000;
    const startTime = Date.now();
    while (Date.now() - startTime < maxWaitMs) {
      if (earlyExitError) {
        throw earlyExitError;
      }
      if (await this.isPortOpen(this.port)) {
        this.isRunning = true;
        await this.configureLanPrivileges();
        return { host: '127.0.0.1', port: this.port };
      }
      await new Promise((r) => setTimeout(r, 300));
    }

    throw new Error(
      `Timeout iniciando el motor MySQL embebido en puerto ${this.port}.\nLog: ${stderrLogs.trim() || 'Sin mensajes'}`
    );
  }

  async configureLanPrivileges() {
    let conn;
    const escapedPass = this.lanPassword.replace(/'/g, "''");
    try {
      conn = await mysql.createConnection({
        host: '127.0.0.1',
        port: this.port,
        user: this.rootUser,
        password: this.rootPassword
      });

      await conn.query(
        `CREATE DATABASE IF NOT EXISTS \`${this.dbName}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`
      );
      await conn.query(
        `CREATE USER IF NOT EXISTS '${this.lanUser}'@'%' IDENTIFIED BY '${escapedPass}'`
      );
      await conn.query(
        `ALTER USER '${this.lanUser}'@'%' IDENTIFIED BY '${escapedPass}'`
      );
      await conn.query(
        `GRANT ALL PRIVILEGES ON \`${this.dbName}\`.* TO '${this.lanUser}'@'%' WITH GRANT OPTION`
      );
      await conn.query(`GRANT PROCESS ON *.* TO '${this.lanUser}'@'%'`);
      await conn.query('FLUSH PRIVILEGES');
    } finally {
      if (conn) await conn.end();
    }
  }

  async stop() {
    const proc = this.process;
    if (!proc) return;

    const exitPromise = new Promise((resolve) => {
      if (proc.exitCode !== null) {
        resolve();
        return;
      }
      proc.once('exit', resolve);
      setTimeout(resolve, 3500);
    });

    try {
      const conn = await mysql.createConnection({
        host: '127.0.0.1',
        port: this.port,
        user: this.rootUser,
        password: this.rootPassword,
        connectTimeout: 1500
      });
      await conn.query('SHUTDOWN');
      await conn.end();
      await exitPromise;
    } catch {
      try {
        if (proc.exitCode === null) proc.kill('SIGTERM');
      } catch { }
      await exitPromise;
    } finally {
      this.process = null;
      this.isRunning = false;
    }
  }
}

module.exports = new MySQLEmbeddedManager();