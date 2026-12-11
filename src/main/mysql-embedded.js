const { spawn, execFile, execFileSync } = require('child_process');
const path = require('path');
const fs = require('fs');
const os = require('os');
const net = require('net');
const mysql = require('mysql2/promise');
const { paths } = require('./paths');

class MySQLEmbeddedManager {
  constructor() {
    this.process = null;
    this._stoppingPromise = null;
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
    const escapedPass = this.lanPassword.replace(/'/g, "''");
    const sqlStatements = [
      `CREATE USER IF NOT EXISTS '${this.rootUser}'@'127.0.0.1' IDENTIFIED BY '';`,
      `GRANT ALL PRIVILEGES ON *.* TO '${this.rootUser}'@'127.0.0.1' WITH GRANT OPTION;`,
      `CREATE DATABASE IF NOT EXISTS \`${this.dbName}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;`,
      `CREATE USER IF NOT EXISTS '${this.lanUser}'@'%' IDENTIFIED BY '${escapedPass}';`,
      `ALTER USER '${this.lanUser}'@'%' IDENTIFIED BY '${escapedPass}';`,
      `GRANT ALL PRIVILEGES ON \`${this.dbName}\`.* TO '${this.lanUser}'@'%' WITH GRANT OPTION;`,
      `GRANT PROCESS ON *.* TO '${this.lanUser}'@'%';`,
      'FLUSH PRIVILEGES;',
      ''
    ].join('\n');

    const initFilePath = path.join(
      os.tmpdir(),
      `mercadito_init_${process.pid}_${Date.now()}.sql`
    );
    fs.writeFileSync(initFilePath, sqlStatements, { encoding: 'utf8', mode: 0o600 });
    return initFilePath;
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

    if (this.isRunning && this.process && (await this.isPortOpen(this.port))) {
      return { host: '127.0.0.1', port: this.port };
    }

    if (!fs.existsSync(this.mysqldPath)) {
      throw new Error(`Binario de MySQL no encontrado en: ${this.mysqldPath}`);
    }

    // Limpiar cualquier instancia previa huérfana de este mismo binario antes de iniciar
    if (!this.process && (await this.isPortOpen(this.port))) {
      this.killOrphanProcess();
      await new Promise((r) => setTimeout(r, 400));
    }

    // Si otro servicio externo ocupa el puerto, buscar el siguiente libre
    while (await this.isPortOpen(this.port)) {
      this.port += 1;
    }

    await this.initializeDataDir();
    this.ensureWindowsFirewallRule();

    const initFilePath = this.createBootstrapInitFile();
    const normalizedInitPath = initFilePath.replace(/\\/g, '/');

    const args = [
      `--basedir=${this.baseDir}`,
      `--datadir=${this.dataDir}`,
      `--port=${this.port}`,
      `--init-file=${normalizedInitPath}`,
      '--bind-address=0.0.0.0',
      '--character-set-server=utf8mb4',
      '--collation-server=utf8mb4_unicode_ci',
      '--default-time-zone=-03:00',
      '--max-connections=150',
      '--innodb-flush-log-at-trx-commit=1',
      '--skip-name-resolve'
    ];

    let earlyExitError = null;
    let stderrLogs = '';

    try {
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
    } finally {
      try {
        if (fs.existsSync(initFilePath)) {
          fs.unlinkSync(initFilePath);
        }
      } catch { }
    }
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
    if (this._stoppingPromise) return this._stoppingPromise;

    this._stoppingPromise = (async () => {
      const proc = this.process;
      try {
        if (proc && proc.exitCode === null) {
          const waitForExit = (timeoutMs) =>
            new Promise((resolve) => {
              if (proc.exitCode !== null) return resolve(true);
              let settled = false;
              const onExit = () => {
                if (settled) return;
                settled = true;
                clearTimeout(timer);
                resolve(true);
              };
              const timer = setTimeout(() => {
                if (settled) return;
                settled = true;
                proc.removeListener('exit', onExit);
                resolve(proc.exitCode !== null);
              }, timeoutMs);
              proc.once('exit', onExit);
            });

          // 1. Apagado limpio vía SQL SHUTDOWN para vaciar buffers InnoDB
          try {
            const conn = await mysql.createConnection({
              host: '127.0.0.1',
              port: this.port,
              user: this.rootUser,
              password: this.rootPassword,
              connectTimeout: 1500
            });
            await conn.query('SHUTDOWN');
            await conn.end().catch(() => { });
          } catch { }

          // 2. Esperar hasta 4.5s a que mysqld.exe cierre solo; si sigue abierto, forzar cierre
          const exitedGracefully = await waitForExit(4500);
          if (!exitedGracefully && proc.exitCode === null) {
            try { proc.kill('SIGKILL'); } catch { }
            await waitForExit(1000);
          }
        }
      } finally {
        // Garantizar que ningún mysqld.exe propio quede huérfano en Windows
        this.killOrphanProcess();
        this.process = null;
        this.isRunning = false;
        this._stoppingPromise = null;
      }
    })();

    return this._stoppingPromise;
  }
}

module.exports = new MySQLEmbeddedManager();