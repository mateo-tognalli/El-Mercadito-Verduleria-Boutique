const dgram = require('dgram');
const os = require('os');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const EventEmitter = require('events');
const mysql = require('mysql2/promise');
const { app } = require('electron');
const mysqlEmbedded = require('./mysql-embedded');

const UDP_PORT = 41234;
const CLUSTER_MAGIC = 'EL_MERCADITO_CLUSTER_V2';
const HEARTBEAT_INTERVAL_MS = 1000;
const FAILOVER_TIMEOUT_MS = 3500;
const SYNC_INTERVAL_MS = 4000;
const AUTO_INCREMENT_STEP = 10;

const REPLICATED_TABLES = [
  { name: 'usuarios', pk: 'id' },
  { name: 'configuracion', pk: 'clave' },
  { name: 'clientes', pk: 'id' },
  { name: 'proveedores', pk: 'id' },
  { name: 'productos', pk: 'id' },
  { name: 'ventas', pk: 'id' },
  { name: 'ventas_detalle', pk: 'id' },
  { name: 'compras', pk: 'id' },
  { name: 'compras_detalle', pk: 'id' },
  { name: 'facturas_arca', pk: 'id' }
];

function normalizeDataVersion(v) {
  if (v && typeof v === 'object') {
    return {
      maxIds: Number(v.maxIds) || 0,
      maxTs: Number(v.maxTs) || 0,
    };
  }
  const num = Number(v) || 0;
  return {
    maxIds: Math.floor(num / 10000000000),
    maxTs: num % 10000000000,
  };
}

function compareDataVersions(a, b) {
  const va = normalizeDataVersion(a);
  const vb = normalizeDataVersion(b);
  if (va.maxIds !== vb.maxIds) return va.maxIds > vb.maxIds ? 1 : -1;
  if (va.maxTs !== vb.maxTs) return va.maxTs > vb.maxTs ? 1 : -1;
  return 0;
}

function subtractSecondsFromMysqlTimestamp(tsString, seconds = 5) {
  if (!tsString || typeof tsString !== 'string') return '1970-01-01 00:00:00';
  const match = tsString.match(/^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2}):(\d{2})/);
  if (!match) return '1970-01-01 00:00:00';
  const utcMs = Date.UTC(
    Number(match[1]),
    Number(match[2]) - 1,
    Number(match[3]),
    Number(match[4]),
    Number(match[5]),
    Number(match[6])
  );
  const shifted = new Date(Math.max(0, utcMs - seconds * 1000));
  const pad = (n) => String(n).padStart(2, '0');
  return `${shifted.getUTCFullYear()}-${pad(shifted.getUTCMonth() + 1)}-${pad(shifted.getUTCDate())} ${pad(shifted.getUTCHours())}:${pad(shifted.getUTCMinutes())}:${pad(shifted.getUTCSeconds())}`;
}

function computeDefaultOffset(nodeId) {
  const hash = crypto.createHash('sha256').update(String(nodeId)).digest();
  return (hash.readUInt16BE(0) % AUTO_INCREMENT_STEP) + 1;
}

class LanClusterManager extends EventEmitter {
  constructor() {
    super();
    this.configPath = path.join(app.getPath('userData'), 'terminal-node.json');
    this.nodeIdentity = this.loadOrCreateIdentity();

    this.role = 'INIT'; // 'INIT' | 'MASTER' | 'SLAVE' | 'ELECTION'
    this.epoch = 1;
    this.dataVersion = { maxIds: 0, maxTs: 0 };

    this.masterInfo = null;
    this.lastMasterHeartbeat = 0;

    this.socket = null;
    this.heartbeatTimer = null;
    this.watchdogTimer = null;
    this.syncTimer = null;
    this.isSyncing = false;
    this._pendingSync = false;
    this._dataVersionDirty = true;
    this._lastVersionCheck = 0;
    this._monitorConn = null;
    this.electionCandidates = new Map();
    this.syncWatermarks = {};
    this.syncMaxIds = {};
  }

  resetSyncState() {
    this.syncWatermarks = {};
    this.syncMaxIds = {};
  }

  loadOrCreateIdentity() {
    if (fs.existsSync(this.configPath)) {
      try {
        const parsed = JSON.parse(fs.readFileSync(this.configPath, 'utf8'));
        if (parsed.nodeId && parsed.terminalName) {
          if (!Number.isInteger(parsed.autoIncrementOffset) || parsed.autoIncrementOffset < 1 || parsed.autoIncrementOffset > AUTO_INCREMENT_STEP) {
            parsed.autoIncrementOffset = computeDefaultOffset(parsed.nodeId);
            fs.writeFileSync(this.configPath, JSON.stringify(parsed, null, 2), 'utf8');
          }
          return parsed;
        }
      } catch { }
    }
    const nodeId = crypto.randomUUID();
    const shortId = crypto.randomBytes(2).toString('hex').toUpperCase();
    const identity = {
      nodeId,
      terminalName: `CAJA-${shortId}`,
      ptoVtaArca: 1,
      autoIncrementOffset: computeDefaultOffset(nodeId),
      createdAt: Date.now()
    };
    fs.writeFileSync(this.configPath, JSON.stringify(identity, null, 2), 'utf8');
    return identity;
  }

  updateTerminalSettings({ terminalName, ptoVtaArca }) {
    if (terminalName && String(terminalName).trim()) {
      this.nodeIdentity.terminalName = String(terminalName).trim().toUpperCase();
      if (this.role === 'MASTER' && this.masterInfo) {
        this.masterInfo.terminalName = this.nodeIdentity.terminalName;
      }
    }
    if (Number.isInteger(Number(ptoVtaArca)) && Number(ptoVtaArca) > 0) {
      this.nodeIdentity.ptoVtaArca = Number(ptoVtaArca);
    }
    fs.writeFileSync(this.configPath, JSON.stringify(this.nodeIdentity, null, 2), 'utf8');
    return this.nodeIdentity;
  }

  async configureLocalAutoIncrement() {
    let conn;
    try {
      conn = await mysql.createConnection({
        host: '127.0.0.1',
        port: mysqlEmbedded.port,
        user: mysqlEmbedded.rootUser,
        password: mysqlEmbedded.rootPassword
      });
      const offset = Number(this.nodeIdentity.autoIncrementOffset) || 1;
      await conn.query(`SET GLOBAL auto_increment_increment = ${AUTO_INCREMENT_STEP}`);
      await conn.query(`SET GLOBAL auto_increment_offset = ${offset}`);
    } catch (err) {
      console.warn('[LAN-CLUSTER] No se pudo configurar auto_increment_offset local:', err.message);
    } finally {
      if (conn) await conn.end().catch(() => { });
    }
  }

  getLocalLanIPs() {
    const interfaces = os.networkInterfaces();
    const results = [];
    const virtualPattern = /(vethernet|wsl|vmware|virtualbox|vbox|hyper-v|docker|loopback)/i;

    for (const [name, ifaceList] of Object.entries(interfaces)) {
      const isVirtual = virtualPattern.test(name);
      for (const iface of ifaceList || []) {
        if (iface.family === 'IPv4' && !iface.internal) {
          results.push({
            name,
            isVirtual,
            address: iface.address,
            netmask: iface.netmask,
            broadcast: this.computeBroadcast(iface.address, iface.netmask)
          });
        }
      }
    }
    return results;
  }

  computeBroadcast(ip, mask) {
    const ipParts = ip.split('.').map(Number);
    const maskParts = mask.split('.').map(Number);
    return ipParts.map((part, i) => (part | (~maskParts[i] & 255))).join('.');
  }

  getPrimaryLocalIp() {
    const ips = this.getLocalLanIPs().filter((i) => !i.address.startsWith('169.254.'));
    const privateLanPattern = /^(192\.168\.|10\.|172\.(1[6-9]|2\d|3[01])\.)/;

    const physicalPrivate = ips.find((i) => !i.isVirtual && privateLanPattern.test(i.address));
    if (physicalPrivate) return physicalPrivate.address;

    const physicalAny = ips.find((i) => !i.isVirtual);
    if (physicalAny) return physicalAny.address;

    return ips.length > 0 ? ips[0].address : '127.0.0.1';
  }

  broadcastPacket(payload) {
    if (!this.socket) return;
    const message = Buffer.from(
      JSON.stringify({
        magic: CLUSTER_MAGIC,
        senderId: this.nodeIdentity.nodeId,
        terminalName: this.nodeIdentity.terminalName,
        ...payload
      })
    );

    const targets = new Set(['255.255.255.255']);
    for (const iface of this.getLocalLanIPs()) {
      targets.add(iface.broadcast);
    }

    for (const targetIp of targets) {
      this.socket.send(message, 0, message.length, UDP_PORT, targetIp, () => { });
    }
  }

  sendUnicast(targetIp, payload) {
    if (!this.socket) return;
    const message = Buffer.from(
      JSON.stringify({
        magic: CLUSTER_MAGIC,
        senderId: this.nodeIdentity.nodeId,
        terminalName: this.nodeIdentity.terminalName,
        ...payload
      })
    );
    this.socket.send(message, 0, message.length, UDP_PORT, targetIp, () => { });
  }

  async start(bootstrapSchemaCallback) {
    this.bootstrapSchemaCallback = bootstrapSchemaCallback;

    // 1. Iniciar MySQL local (Host si somos Master, o Réplica Caliente si somos Slave)
    await mysqlEmbedded.start();
    await this.configureLocalAutoIncrement();

    if (this.bootstrapSchemaCallback) {
      await this.bootstrapSchemaCallback({
        host: '127.0.0.1',
        port: mysqlEmbedded.port,
        user: mysqlEmbedded.rootUser,
        password: mysqlEmbedded.rootPassword,
        database: mysqlEmbedded.dbName
      });
    }

    this.dataVersion = await this.computeLocalDataVersion(true);

    // 2. Abrir socket UDP con SO_REUSEADDR
    await this.bindUdpSocket();

    // 3. Descubrimiento automático en LAN
    const discoveredMaster = await this.discoverExistingMaster(1800);

    if (discoveredMaster && compareDataVersions(discoveredMaster.dataVersion, this.dataVersion) >= 0) {
      await this.becomeSlave(discoveredMaster);
    } else {
      if (discoveredMaster && discoveredMaster.epoch >= this.epoch) {
        this.epoch = discoveredMaster.epoch;
      }
      await this.becomeMaster();
    }

    this.startWatchdog();
    return this.getClusterStatus();
  }

  bindUdpSocket() {
    return new Promise((resolve) => {
      this.socket = dgram.createSocket({ type: 'udp4', reuseAddr: true });
      this.socket.on('error', (err) => {
        console.error('[LAN-CLUSTER] UDP Error:', err.message);
      });
      this.socket.on('message', (msg, rinfo) => this.handleUdpMessage(msg, rinfo));
      this.socket.bind(UDP_PORT, '0.0.0.0', () => {
        this.socket.setBroadcast(true);
        resolve();
      });
    });
  }

  discoverExistingMaster(timeoutMs) {
    return new Promise((resolve) => {
      let bestMaster = null;

      const onAnnounce = (masterData) => {
        if (
          !bestMaster ||
          masterData.epoch > bestMaster.epoch ||
          (masterData.epoch === bestMaster.epoch &&
            compareDataVersions(masterData.dataVersion, bestMaster.dataVersion) > 0)
        ) {
          bestMaster = masterData;
        }
      };

      this.on('_master_discovered', onAnnounce);

      this.broadcastPacket({ type: 'DISCOVER' });
      const retry = setTimeout(() => this.broadcastPacket({ type: 'DISCOVER' }), 600);

      setTimeout(() => {
        clearTimeout(retry);
        this.removeListener('_master_discovered', onAnnounce);
        resolve(bestMaster);
      }, timeoutMs);
    });
  }

  handleUdpMessage(rawMsg, rinfo) {
    let msg;
    try {
      msg = JSON.parse(rawMsg.toString('utf8'));
    } catch {
      return;
    }

    if (msg.magic !== CLUSTER_MAGIC || msg.senderId === this.nodeIdentity.nodeId) return;

    const senderIp = rinfo.address;

    switch (msg.type) {
      case 'DISCOVER': {
        if (this.role === 'MASTER') {
          this.sendUnicast(senderIp, {
            type: 'MASTER_ANNOUNCE',
            ip: this.getPrimaryLocalIp(),
            port: mysqlEmbedded.port,
            epoch: this.epoch,
            dataVersion: this.dataVersion
          });
        }
        break;
      }

      case 'MASTER_STEPDOWN': {
        if (this.role === 'SLAVE' && (!this.masterInfo || this.masterInfo.nodeId === msg.senderId)) {
          console.log(`[LAN-CLUSTER] Master ${msg.terminalName} cerró sesión. Iniciando promoción inmediata...`);
          this.triggerFailoverElection();
        }
        break;
      }

      case 'MASTER_ANNOUNCE':
      case 'HEARTBEAT': {
        const incoming = {
          nodeId: msg.senderId,
          terminalName: msg.terminalName,
          ip: senderIp,
          port: msg.port || mysqlEmbedded.port,
          epoch: msg.epoch || 1,
          dataVersion: normalizeDataVersion(msg.dataVersion)
        };

        if (this.role === 'INIT') {
          this.emit('_master_discovered', incoming);
          return;
        }

        // Resolución anti Split-Brain
        if (this.role === 'MASTER') {
          const versionCmp = compareDataVersions(incoming.dataVersion, this.dataVersion);
          const remoteWins =
            incoming.epoch > this.epoch ||
            (incoming.epoch === this.epoch && versionCmp > 0) ||
            (incoming.epoch === this.epoch &&
              versionCmp === 0 &&
              incoming.nodeId < this.nodeIdentity.nodeId);

          if (remoteWins) {
            console.warn(
              `[LAN-CLUSTER] Split-brain resuelto: cediendo rol MASTER a ${incoming.terminalName} (${incoming.ip})`
            );
            this.resetSyncState();
            this.becomeSlave(incoming);
          }
          return;
        }

        if (this.role === 'ELECTION') {
          if (incoming.epoch > this.epoch || compareDataVersions(incoming.dataVersion, this.dataVersion) >= 0) {
            this.resetSyncState();
            this.becomeSlave(incoming);
          }
          return;
        }

        if (!this.masterInfo || incoming.epoch >= this.masterInfo.epoch) {
          const masterChanged =
            !this.masterInfo ||
            this.masterInfo.ip !== incoming.ip ||
            this.masterInfo.port !== incoming.port;
          this.masterInfo = incoming;
          this.epoch = incoming.epoch;
          this.lastMasterHeartbeat = Date.now();

          if (masterChanged && this.role === 'SLAVE') {
            this.resetSyncState();
            this.emit('master-changed', this.getConnectionConfig());
            this.syncFromMaster().catch(() => { });
          }
        }
        break;
      }

      case 'ELECTION_CANDIDATE': {
        const candidate = {
          nodeId: msg.senderId,
          terminalName: msg.terminalName,
          ip: senderIp,
          port: msg.port || mysqlEmbedded.port,
          dataVersion: normalizeDataVersion(msg.dataVersion),
          createdAt: msg.createdAt || Number.MAX_SAFE_INTEGER
        };

        if (this.role === 'SLAVE') {
          this.triggerFailoverElection(candidate);
        } else if (this.role === 'ELECTION') {
          this.electionCandidates.set(msg.senderId, candidate);
        }
        break;
      }

      case 'DATA_MUTATED': {
        this._dataVersionDirty = true;
        if (this.role === 'SLAVE') {
          this.syncFromMaster().catch(() => { });
        }
        this.emit('remote-data-changed', msg.entity || 'all');
        break;
      }
    }
  }

  async becomeMaster() {
    this.role = 'MASTER';
    this.epoch += 1;
    this.dataVersion = await this.computeLocalDataVersion(true);

    const localIp = this.getPrimaryLocalIp();
    this.masterInfo = {
      nodeId: this.nodeIdentity.nodeId,
      terminalName: this.nodeIdentity.terminalName,
      ip: localIp,
      port: mysqlEmbedded.port,
      epoch: this.epoch,
      dataVersion: this.dataVersion
    };

    if (this.syncTimer) {
      clearInterval(this.syncTimer);
      this.syncTimer = null;
    }

    if (this.heartbeatTimer) clearInterval(this.heartbeatTimer);
    this.heartbeatTimer = setInterval(async () => {
      this.dataVersion = await this.computeLocalDataVersion(false);
      this.broadcastPacket({
        type: 'HEARTBEAT',
        ip: this.getPrimaryLocalIp(),
        port: mysqlEmbedded.port,
        epoch: this.epoch,
        dataVersion: this.dataVersion
      });
    }, HEARTBEAT_INTERVAL_MS);

    this.broadcastPacket({
      type: 'MASTER_ANNOUNCE',
      ip: localIp,
      port: mysqlEmbedded.port,
      epoch: this.epoch,
      dataVersion: this.dataVersion
    });

    console.log(`[LAN-CLUSTER] Nodo promovido a MASTER (Epoch ${this.epoch}) en ${localIp}`);
    this.emit('master-changed', this.getConnectionConfig());
  }

  async becomeSlave(masterData) {
    this.role = 'SLAVE';
    this.masterInfo = masterData;
    this.epoch = masterData.epoch;
    this.lastMasterHeartbeat = Date.now();
    this.resetSyncState();

    if (this.heartbeatTimer) {
      clearInterval(this.heartbeatTimer);
      this.heartbeatTimer = null;
    }

    console.log(`[LAN-CLUSTER] Conectado como SLAVE al MASTER ${masterData.terminalName} (${masterData.ip})`);
    this.emit('master-changed', this.getConnectionConfig());

    await this.syncFromMaster().catch((err) =>
      console.error('[LAN-CLUSTER] Error en sync inicial:', err.message)
    );

    if (this.syncTimer) clearInterval(this.syncTimer);
    this.syncTimer = setInterval(() => {
      this.syncFromMaster().catch(() => { });
    }, SYNC_INTERVAL_MS);
  }

  startWatchdog() {
    if (this.watchdogTimer) clearInterval(this.watchdogTimer);
    this.watchdogTimer = setInterval(() => {
      if (this.role === 'SLAVE') {
        const elapsed = Date.now() - this.lastMasterHeartbeat;
        if (elapsed > FAILOVER_TIMEOUT_MS) {
          console.warn(`[LAN-CLUSTER] Master no responde hace ${elapsed}ms. Iniciando elección de Failover...`);
          this.triggerFailoverElection();
        }
      }
    }, 800);
  }

  async triggerFailoverElection(initialCandidate = null) {
    if (this.role === 'ELECTION' || this.role === 'MASTER') return;
    this.role = 'ELECTION';
    this.electionCandidates.clear();

    if (initialCandidate && initialCandidate.nodeId) {
      this.electionCandidates.set(initialCandidate.nodeId, initialCandidate);
    }

    this.dataVersion = await this.computeLocalDataVersion(true);
    const selfCandidate = {
      nodeId: this.nodeIdentity.nodeId,
      terminalName: this.nodeIdentity.terminalName,
      ip: this.getPrimaryLocalIp(),
      port: mysqlEmbedded.port,
      dataVersion: this.dataVersion,
      createdAt: this.nodeIdentity.createdAt
    };
    this.electionCandidates.set(selfCandidate.nodeId, selfCandidate);

    this.broadcastPacket({
      type: 'ELECTION_CANDIDATE',
      port: selfCandidate.port,
      dataVersion: selfCandidate.dataVersion,
      createdAt: selfCandidate.createdAt
    });

    await new Promise((r) => setTimeout(r, 900));

    if (this.role !== 'ELECTION') return;

    const candidates = Array.from(this.electionCandidates.values());
    candidates.sort((a, b) => {
      const versionCmp = compareDataVersions(b.dataVersion, a.dataVersion);
      if (versionCmp !== 0) return versionCmp;
      if (a.createdAt !== b.createdAt) return a.createdAt - b.createdAt;
      return a.nodeId.localeCompare(b.nodeId);
    });

    const winner = candidates[0];
    if (winner && winner.nodeId === this.nodeIdentity.nodeId) {
      await this.becomeMaster();
    } else if (winner) {
      this.masterInfo = {
        nodeId: winner.nodeId,
        terminalName: winner.terminalName,
        ip: winner.ip,
        port: winner.port || mysqlEmbedded.port,
        epoch: this.epoch,
        dataVersion: winner.dataVersion
      };
      this.role = 'SLAVE';
      this.lastMasterHeartbeat = Date.now();
      this.resetSyncState();
      this.emit('master-changed', this.getConnectionConfig());
    }
  }

  async getMonitorConnection() {
    if (this._monitorConn) {
      try {
        await this._monitorConn.ping();
        return this._monitorConn;
      } catch {
        try { await this._monitorConn.end(); } catch { }
        this._monitorConn = null;
      }
    }

    this._monitorConn = await mysql.createConnection({
      host: '127.0.0.1',
      port: mysqlEmbedded.port,
      user: mysqlEmbedded.rootUser,
      password: mysqlEmbedded.rootPassword,
      database: mysqlEmbedded.dbName
    });
    return this._monitorConn;
  }

  async computeLocalDataVersion(force = false) {
    const now = Date.now();
    if (!force && !this._dataVersionDirty && now - this._lastVersionCheck < 10000) {
      return this.dataVersion;
    }

    try {
      const conn = await this.getMonitorConnection();
      const [[row]] = await conn.query(`
        SELECT
          (
            (SELECT COALESCE(MAX(id), 0) FROM ventas) +
            (SELECT COALESCE(MAX(id), 0) FROM compras) +
            (SELECT COALESCE(MAX(id), 0) FROM facturas_arca) +
            (SELECT COALESCE(MAX(id), 0) FROM productos) +
            (SELECT COALESCE(MAX(id), 0) FROM clientes) +
            (SELECT COALESCE(MAX(id), 0) FROM proveedores)
          ) AS max_ids,
          COALESCE(UNIX_TIMESTAMP(GREATEST(
            COALESCE((SELECT MAX(updated_at) FROM ventas), '1970-01-01'),
            COALESCE((SELECT MAX(updated_at) FROM compras), '1970-01-01'),
            COALESCE((SELECT MAX(updated_at) FROM facturas_arca), '1970-01-01'),
            COALESCE((SELECT MAX(updated_at) FROM productos), '1970-01-01'),
            COALESCE((SELECT MAX(updated_at) FROM clientes), '1970-01-01'),
            COALESCE((SELECT MAX(updated_at) FROM proveedores), '1970-01-01'),
            COALESCE((SELECT MAX(updated_at) FROM usuarios), '1970-01-01'),
            COALESCE((SELECT MAX(updated_at) FROM configuracion), '1970-01-01')
          )), 0) AS max_ts
      `);
      this._dataVersionDirty = false;
      this._lastVersionCheck = now;
      return {
        maxIds: Number(row?.max_ids || 0),
        maxTs: Number(row?.max_ts || 0),
      };
    } catch {
      if (this._monitorConn) {
        try { await this._monitorConn.end(); } catch { }
        this._monitorConn = null;
      }
      return this.dataVersion;
    }
  }

  async syncFromMaster() {
    if (this.role !== 'SLAVE' || !this.masterInfo) return;
    if (this.isSyncing) {
      this._pendingSync = true;
      return;
    }

    this.isSyncing = true;
    this._pendingSync = false;

    let remoteConn;
    let localConn;
    try {
      remoteConn = await mysql.createConnection({
        host: this.masterInfo.ip,
        port: this.masterInfo.port,
        user: mysqlEmbedded.lanUser,
        password: mysqlEmbedded.lanPassword,
        database: mysqlEmbedded.dbName,
        connectTimeout: 2500,
        dateStrings: true,
        allowPublicKeyRetrieval: true
      });

      localConn = await mysql.createConnection({
        host: '127.0.0.1',
        port: mysqlEmbedded.port,
        user: mysqlEmbedded.rootUser,
        password: mysqlEmbedded.rootPassword,
        database: mysqlEmbedded.dbName,
        dateStrings: true,
        allowPublicKeyRetrieval: true
      });

      await localConn.query('SET FOREIGN_KEY_CHECKS = 0');
      await localConn.beginTransaction();

      const CHUNK_SIZE = 100;
      for (const table of REPLICATED_TABLES) {
        const lastSync = this.syncWatermarks[table.name] || '1970-01-01 00:00:00';
        const lastMaxId = this.syncMaxIds[table.name] || 0;

        const [rows] = table.pk === 'id'
          ? await remoteConn.query(
            `SELECT * FROM \`${table.name}\` WHERE updated_at >= ? OR id > ? ORDER BY updated_at ASC, id ASC`,
            [lastSync, lastMaxId]
          )
          : await remoteConn.query(
            `SELECT * FROM \`${table.name}\` WHERE updated_at >= ? ORDER BY updated_at ASC`,
            [lastSync]
          );

        if (rows.length > 0) {
          const columns = Object.keys(rows[0]);
          const colList = columns.map((c) => `\`${c}\``).join(', ');
          const rowPlaceholder = `(${columns.map(() => '?').join(', ')})`;
          const updateClause = columns
            .filter((c) => c !== table.pk)
            .map((c) => `\`${c}\` = VALUES(\`${c}\`)`)
            .join(', ');

          for (let i = 0; i < rows.length; i += CHUNK_SIZE) {
            const chunk = rows.slice(i, i + CHUNK_SIZE);
            const placeholders = chunk.map(() => rowPlaceholder).join(', ');
            const sql = `INSERT INTO \`${table.name}\` (${colList}) VALUES ${placeholders} ON DUPLICATE KEY UPDATE ${updateClause}`;
            const values = [];
            for (const row of chunk) {
              for (const col of columns) {
                values.push(row[col]);
              }
            }
            await localConn.query(sql, values);
          }

          let maxUpdatedStr = null;
          let maxIdSeen = lastMaxId;
          for (const row of rows) {
            if (row.updated_at && (!maxUpdatedStr || String(row.updated_at) > maxUpdatedStr)) {
              maxUpdatedStr = String(row.updated_at);
            }
            if (table.pk === 'id' && Number(row.id) > maxIdSeen) {
              maxIdSeen = Number(row.id);
            }
          }

          if (maxUpdatedStr) {
            this.syncWatermarks[table.name] = subtractSecondsFromMysqlTimestamp(maxUpdatedStr, 5);
          }
          if (table.pk === 'id') {
            this.syncMaxIds[table.name] = maxIdSeen;
          }
        }
      }

      await localConn.commit();
      await localConn.query('SET FOREIGN_KEY_CHECKS = 1');
      this.dataVersion = await this.computeLocalDataVersion(true);
    } catch (err) {
      if (localConn) {
        await localConn.rollback().catch(() => { });
        await localConn.query('SET FOREIGN_KEY_CHECKS = 1').catch(() => { });
      }
      throw err;
    } finally {
      if (remoteConn) await remoteConn.end().catch(() => { });
      if (localConn) await localConn.end().catch(() => { });
      this.isSyncing = false;

      if (this._pendingSync && this.role === 'SLAVE') {
        this._pendingSync = false;
        this.syncFromMaster().catch(() => { });
      }
    }
  }

  notifyDataMutated(entity = 'all') {
    this._dataVersionDirty = true;
    this.broadcastPacket({ type: 'DATA_MUTATED', entity });
    if (this.role === 'SLAVE') {
      this.syncFromMaster().catch(() => { });
    }
  }

  getConnectionConfig() {
    if (this.role === 'MASTER' || !this.masterInfo) {
      return {
        host: '127.0.0.1',
        port: mysqlEmbedded.port,
        user: mysqlEmbedded.rootUser,
        password: mysqlEmbedded.rootPassword,
        database: mysqlEmbedded.dbName
      };
    }
    return {
      host: this.masterInfo.ip,
      port: this.masterInfo.port,
      user: mysqlEmbedded.lanUser,
      password: mysqlEmbedded.lanPassword,
      database: mysqlEmbedded.dbName
    };
  }

  getClusterStatus() {
    return {
      nodeId: this.nodeIdentity.nodeId,
      terminalName: this.nodeIdentity.terminalName,
      ptoVtaArca: this.nodeIdentity.ptoVtaArca,
      autoIncrementOffset: this.nodeIdentity.autoIncrementOffset,
      role: this.role,
      epoch: this.epoch,
      localIp: this.getPrimaryLocalIp(),
      masterIp: this.masterInfo?.ip || this.getPrimaryLocalIp(),
      masterTerminal: this.masterInfo?.terminalName || this.nodeIdentity.terminalName
    };
  }

  async stop() {
    const wasMaster = this.role === 'MASTER';
    this.role = 'STOPPED';

    if (this.heartbeatTimer) {
      clearInterval(this.heartbeatTimer);
      this.heartbeatTimer = null;
    }
    if (this.watchdogTimer) {
      clearInterval(this.watchdogTimer);
      this.watchdogTimer = null;
    }
    if (this.syncTimer) {
      clearInterval(this.syncTimer);
      this.syncTimer = null;
    }

    // Avisar a las demás cajas si éramos MASTER para que promuevan otro nodo al instante
    if (wasMaster && this.socket) {
      this.broadcastPacket({ type: 'MASTER_STEPDOWN' });
      await new Promise((r) => setTimeout(r, 80));
      this.broadcastPacket({ type: 'MASTER_STEPDOWN' });
      await new Promise((r) => setTimeout(r, 60));
    }

    if (this._monitorConn) {
      try { await this._monitorConn.end(); } catch { }
      this._monitorConn = null;
    }

    if (this.socket) {
      try { this.socket.close(); } catch { }
      this.socket = null;
    }

    await mysqlEmbedded.stop();
  }
}

module.exports = new LanClusterManager();