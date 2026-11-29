// ============================================================
// src/main/db-bootstrap.js
// Crea la base de datos, ejecuta schema.sql en instalaciones
// nuevas y garantiza el usuario administrador inicial.
// ============================================================

const fs = require('fs');
const mysql = require('mysql2/promise');
const { paths } = require('./paths');

async function bootstrapDatabase() {
  const host = process.env.DB_HOST || '127.0.0.1';
  const port = Number(process.env.DB_PORT) || 3307;
  const user = process.env.DB_USER || 'root';
  const password =
    process.env.DB_PASSWORD !== undefined ? process.env.DB_PASSWORD : '';
  const dbName = process.env.DB_NAME || 'el_mercadito';

  const conn = await mysql.createConnection({
    host,
    port,
    user,
    password,
    multipleStatements: true,
  });

  try {
    // 1. Crear base de datos si no existe
    await conn.query(
      `CREATE DATABASE IF NOT EXISTS \`${dbName}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;`
    );
    await conn.query(`USE \`${dbName}\`;`);

    // 2. Ejecutar schema.sql si la base está vacía
    const [tables] = await conn.query('SHOW TABLES;');
    if (tables.length === 0) {
      if (!fs.existsSync(paths.schemaSql)) {
        throw new Error(`No se encontró el archivo de esquema en: ${paths.schemaSql}`);
      }
      const schema = fs.readFileSync(paths.schemaSql, 'utf8');
      await conn.query(schema);
      console.log('✔ Tablas creadas desde schema.sql.');
    }

    // 3. Garantizar que exista el usuario administrador inicial (reemplaza npm run seed en producción)
    const [existingUsers] = await conn.query(
      'SELECT COUNT(*) AS total FROM usuarios'
    );

    if (existingUsers[0].total === 0) {
      await conn.execute(
        `INSERT INTO usuarios (username, password, nombre_completo, email)
         VALUES (?, ?, ?, ?)`,
        ['admin', 'admin123', 'Administrador', 'admin@elmercadito.com']
      );
      console.log('✔ Usuario administrador inicial creado (admin / admin123).');
    }
  } finally {
    await conn.end();
  }
}

module.exports = { bootstrapDatabase };