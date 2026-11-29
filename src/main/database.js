// ============================================================
// src/main/database.js
// Pool de conexiones MySQL y funciones helper.
// ============================================================

const mysql = require('mysql2/promise');

let pool = null;

/**
 * Inicializa el pool de conexiones MySQL.
 * Se llama una sola vez al arrancar la aplicación.
 */
function initPool() {
  if (pool) return pool;

  // Respeta contraseña vacía ("") del motor embebido sin caer en fallback
  const dbPassword =
    process.env.DB_PASSWORD !== undefined ? process.env.DB_PASSWORD : '';

  pool = mysql.createPool({
    host: process.env.DB_HOST || '127.0.0.1',
    port: parseInt(process.env.DB_PORT, 10) || 3307,
    user: process.env.DB_USER || 'root',
    password: dbPassword,
    database: process.env.DB_NAME || 'el_mercadito',
    waitForConnections: true,
    connectionLimit: 10,
    queueLimit: 0,
    // Devolver fechas como strings (evita problemas de timezone)
    dateStrings: true,
  });

  return pool;
}

/**
 * Obtiene el pool de conexiones.
 * Lanza error si no fue inicializado.
 */
function getPool() {
  if (!pool) {
    throw new Error('El pool de MySQL no ha sido inicializado. Llamar a initPool() primero.');
  }
  return pool;
}

/**
 * Ejecuta una query parametrizada y devuelve los resultados.
 * Usa prepared statements para prevenir SQL injection.
 *
 * @param {string} sql - Query SQL con placeholders (?)
 * @param {Array} params - Parámetros para los placeholders
 * @returns {Promise<Array>} - [rows, fields]
 */
async function query(sql, params = []) {
  const p = getPool();
  return p.execute(sql, params);
}

/**
 * Calcula los parámetros de paginación a partir de un objeto de filtros.
 * Es "opt-in": si no vienen `pagina` ni `limite`, devuelve null y el
 * handler debe comportarse como antes (sin paginar), para no romper a
 * quienes necesitan el listado completo (selects, búsquedas locales, etc).
 *
 * @param {Object} filtros - Filtros recibidos desde el renderer
 * @param {number} [defaultLimite=50]
 * @param {number} [maxLimite=200]
 * @returns {{pagina:number, limite:number, offset:number}|null}
 */
function calcularPaginacion(filtros = {}, defaultLimite = 50, maxLimite = 200) {
  if (filtros.pagina === undefined && filtros.limite === undefined) {
    return null;
  }
  const pagina = Math.max(1, parseInt(filtros.pagina, 10) || 1);
  const limite = Math.min(maxLimite, Math.max(1, parseInt(filtros.limite, 10) || defaultLimite));
  const offset = (pagina - 1) * limite;
  return { pagina, limite, offset };
}

/**
 * Ejecuta una query paginada: cuenta el total de registros que matchean
 * el WHERE y luego trae solo la página pedida (LIMIT/OFFSET).
 * `sqlBase` y `sqlConteo` deben incluir el WHERE ya armado (sin LIMIT).
 *
 * @param {string} sqlBase - SELECT ... FROM ... [WHERE ...] ORDER BY ...
 * @param {string} sqlConteo - SELECT COUNT(*) AS total FROM ... [WHERE ...]
 * @param {Array} params - Parámetros compartidos por ambas queries
 * @param {{pagina:number, limite:number, offset:number}} paginacion
 */
async function queryPaginada(sqlBase, sqlConteo, params, paginacion) {
  const [countRows] = await query(sqlConteo, params);
  const total = countRows[0].total;

  // LIMIT/OFFSET van interpolados (ya sanitizados como enteros por calcularPaginacion)
  const sql = `${sqlBase} LIMIT ${paginacion.limite} OFFSET ${paginacion.offset}`;
  const [items] = await query(sql, params);

  return {
    items,
    total,
    pagina: paginacion.pagina,
    limite: paginacion.limite,
    totalPaginas: Math.max(1, Math.ceil(total / paginacion.limite)),
  };
}

/**
 * Obtiene una conexión individual del pool para usar en transacciones.
 * IMPORTANTE: Siempre llamar a connection.release() en el finally.
 *
 * @returns {Promise<mysql.PoolConnection>}
 */
async function getConnection() {
  const p = getPool();
  return p.getConnection();
}

/**
 * Verifica que la conexión a MySQL funciona correctamente.
 * Se usa al arrancar la app para validar la configuración.
 *
 * @returns {Promise<boolean>}
 */
async function testConnection() {
  try {
    const p = getPool();
    const [rows] = await p.execute('SELECT 1 AS ok');
    return rows[0].ok === 1;
  } catch (error) {
    console.error('Error al conectar con MySQL:', error.message);
    return false;
  }
}

/**
 * Cierra el pool de conexiones de forma limpia.
 * Se llama al cerrar la aplicación.
 */
async function closePool() {
  if (pool) {
    await pool.end();
    pool = null;
  }
}

module.exports = {
  initPool,
  getPool,
  query,
  calcularPaginacion,
  queryPaginada,
  getConnection,
  testConnection,
  closePool,
};