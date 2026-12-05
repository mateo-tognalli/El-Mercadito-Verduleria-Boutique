const mysql = require('mysql2/promise');
const cluster = require('./lan-cluster');

class ResilientDatabase {
  constructor() {
    this.pool = null;
    this.currentConfigKey = null;

    this.query = this.query.bind(this);
    this.execute = this.execute.bind(this);
    this.getConnection = this.getConnection.bind(this);
    this.withTransaction = this.withTransaction.bind(this);
    this.calcularPaginacion = this.calcularPaginacion.bind(this);
    this.queryPaginada = this.queryPaginada.bind(this);
    this.initPool = this.initPool.bind(this);
    this.testConnection = this.testConnection.bind(this);
    this.closePool = this.closePool.bind(this);

    cluster.on('master-changed', (connConfig) => {
      this.rebuildPool(connConfig);
    });
  }

  initPool() {
    this.rebuildPool(cluster.getConnectionConfig());
  }

  rebuildPool(connConfig) {
    const configKey = `${connConfig.host}:${connConfig.port}:${connConfig.user}:${connConfig.database}`;
    if (this.pool && this.currentConfigKey === configKey) {
      return;
    }

    const oldPool = this.pool;
    this.currentConfigKey = configKey;

    this.pool = mysql.createPool({
      host: connConfig.host,
      port: connConfig.port,
      user: connConfig.user,
      password: connConfig.password,
      database: connConfig.database,
      waitForConnections: true,
      connectionLimit: 15,
      queueLimit: 0,
      connectTimeout: 3000,
      enableKeepAlive: true,
      keepAliveInitialDelay: 5000,
    });

    if (oldPool) {
      oldPool.end().catch(() => { });
    }
  }

  getPool() {
    if (!this.pool) {
      this.rebuildPool(cluster.getConnectionConfig());
    }
    return this.pool;
  }

  async testConnection() {
    try {
      const [rows] = await this.query('SELECT 1 AS ok');
      return rows[0]?.ok === 1;
    } catch {
      return false;
    }
  }

  async closePool() {
    if (this.pool) {
      const poolToClose = this.pool;
      this.pool = null;
      this.currentConfigKey = null;
      await poolToClose.end().catch(() => { });
    }
  }

  isNetworkFailure(err) {
    const transientCodes = new Set([
      'ECONNREFUSED',
      'ECONNRESET',
      'EPIPE',
      'ETIMEDOUT',
      'EHOSTUNREACH',
      'ENETUNREACH',
      'PROTOCOL_CONNECTION_LOST',
      'PROTOCOL_ENQUEUE_AFTER_FATAL_ERROR',
      'PROTOCOL_ENQUEUE_AFTER_QUIT',
      'ER_SERVER_SHUTDOWN',
      'POOL_CLOSED',
    ]);
    return (
      transientCodes.has(err?.code) ||
      String(err?.message || '').includes('Pool is closed')
    );
  }

  isDeadlockFailure(err) {
    return err?.code === 'ER_LOCK_DEADLOCK' || err?.code === 'ER_LOCK_WAIT_TIMEOUT';
  }

  async query(sql, params = []) {
    return this.executeWithFailover(async (pool) => pool.query(sql, params));
  }

  async execute(sql, params = []) {
    return this.executeWithFailover(async (pool) => pool.execute(sql, params));
  }

  async getConnection() {
    return this.executeWithFailover(async (pool) => pool.getConnection());
  }

  async withTransaction(callback) {
    return this.executeWithFailover(async (pool) => {
      const maxDeadlockRetries = 3;
      for (let dlAttempt = 1; dlAttempt <= maxDeadlockRetries; dlAttempt++) {
        const conn = await pool.getConnection();
        try {
          await conn.beginTransaction();
          const result = await callback(conn);
          await conn.commit();
          return result;
        } catch (err) {
          await conn.rollback().catch(() => { });
          if (this.isDeadlockFailure(err) && dlAttempt < maxDeadlockRetries) {
            await new Promise((r) => setTimeout(r, 50 + Math.floor(Math.random() * 100)));
            continue;
          }
          throw err;
        } finally {
          conn.release();
        }
      }
    });
  }

  async executeWithFailover(operationFn, maxRetries = 6) {
    let lastError;
    for (let attempt = 1; attempt <= maxRetries; attempt++) {
      try {
        return await operationFn(this.getPool());
      } catch (err) {
        lastError = err;
        if (!this.isNetworkFailure(err) || attempt === maxRetries) {
          throw err;
        }
        if (cluster.role === 'SLAVE') {
          cluster.triggerFailoverElection().catch(() => { });
        }
        await new Promise((r) => setTimeout(r, 1100));
      }
    }
    throw lastError;
  }

  calcularPaginacion(filtros = {}) {
    if (!filtros || (!filtros.pagina && !filtros.limite)) return null;
    const pagina = Math.max(1, parseInt(filtros.pagina, 10) || 1);
    const limite = Math.min(200, Math.max(1, parseInt(filtros.limite, 10) || 50));
    const offset = (pagina - 1) * limite;
    return { pagina, limite, offset };
  }

  async queryPaginada(dataSql, countSql, params, paginacion) {
    const [[{ total }]] = await this.query(countSql, params);
    const totalNum = Number(total) || 0;
    const totalPaginas = Math.max(1, Math.ceil(totalNum / paginacion.limite));
    const [items] = await this.query(`${dataSql} LIMIT ? OFFSET ?`, [
      ...params,
      paginacion.limite,
      paginacion.offset,
    ]);
    return {
      items,
      total: totalNum,
      pagina: paginacion.pagina,
      limite: paginacion.limite,
      totalPaginas,
    };
  }
}

module.exports = new ResilientDatabase();