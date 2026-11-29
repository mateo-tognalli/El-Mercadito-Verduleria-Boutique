const { spawn, execFileSync } = require('child_process');
const path = require('path');
const fs = require('fs');
const net = require('net');
const { paths } = require('./paths');

let mysqlProcess = null;

function waitForPort(port, host = '127.0.0.1', timeoutMs = 25000) {
  const start = Date.now();
  return new Promise((resolve, reject) => {
    const check = () => {
      const socket = new net.Socket();
      socket.setTimeout(1000);
      socket
        .once('connect', () => {
          socket.destroy();
          resolve();
        })
        .once('error', () => {
          socket.destroy();
          if (Date.now() - start >= timeoutMs) {
            reject(new Error(`Timeout esperando MySQL en puerto ${port}`));
          } else {
            setTimeout(check, 400);
          }
        })
        .once('timeout', () => {
          socket.destroy();
          setTimeout(check, 400);
        })
        .connect(port, host);
    };
    check();
  });
}

async function startEmbeddedMysql(port = 3307) {
  const mysqldExe = path.join(paths.mysqlBinDir, 'mysqld.exe');
  const installDbExe = path.join(paths.mysqlBinDir, 'mysql_install_db.exe');

  // Si no existen binarios embebidos (ej. entorno dev usando MySQL del sistema), omite spawn
  if (!fs.existsSync(mysqldExe)) {
    return false;
  }

  // 1. Primera vez en la PC del cliente: inicializar estructura base de MySQL
  if (!fs.existsSync(paths.mysqlDataDir)) {
    fs.mkdirSync(paths.mysqlDataDir, { recursive: true });
    if (fs.existsSync(installDbExe)) {
      execFileSync(installDbExe, [`--datadir=${paths.mysqlDataDir}`], {
        windowsHide: true
      });
    } else {
      execFileSync(
        mysqldExe,
        ['--initialize-insecure', `--datadir=${paths.mysqlDataDir}`],
        { windowsHide: true }
      );
    }
  }

  // 2. Levantar el servicio en segundo plano sin ventana visible
  mysqlProcess = spawn(
    mysqldExe,
    [
      `--datadir=${paths.mysqlDataDir}`,
      `--port=${port}`,
      '--bind-address=127.0.0.1',
      '--console'
    ],
    {
      windowsHide: true,
      stdio: 'ignore'
    }
  );

  mysqlProcess.on('exit', (code) => {
    mysqlProcess = null;
    if (code !== 0 && code !== null) {
      console.error(`mysqld finalizó inesperadamente con código ${code}`);
    }
  });

  // 3. Esperar a que acepte conexiones TCP antes de abrir la app
  await waitForPort(port);
  return true;
}

function stopEmbeddedMysql(port = 3307) {
  if (!mysqlProcess) return;
  const mysqladminExe = path.join(paths.mysqlBinDir, 'mysqladmin.exe');

  try {
    if (fs.existsSync(mysqladminExe)) {
      execFileSync(
        mysqladminExe,
        ['-h', '127.0.0.1', '-P', String(port), '-u', 'root', 'shutdown'],
        { windowsHide: true, timeout: 5000 }
      );
    } else {
      mysqlProcess.kill('SIGTERM');
    }
  } catch (_) {
    if (mysqlProcess) mysqlProcess.kill();
  }
}

module.exports = { startEmbeddedMysql, stopEmbeddedMysql };