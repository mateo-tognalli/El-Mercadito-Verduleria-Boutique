const mysql = require('mysql2/promise');
const crypto = require('crypto');
const path = require('path');

require('dotenv').config({ path: path.resolve(__dirname, '..', '.env') });

function hashPassword(plain) {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(String(plain), salt, 64).toString('hex');
  return `scrypt:${salt}:${hash}`;
}

async function seed() {
  let connection;
  try {
    connection = await mysql.createConnection({
      host: process.env.DB_HOST || '127.0.0.1',
      port: parseInt(process.env.DB_PORT, 10) || 3307,
      user: process.env.DB_USER || 'root',
      password: process.env.DB_PASSWORD || '',
      database: process.env.DB_NAME || 'el_mercadito',
    });

    const [existingUsers] = await connection.execute('SELECT COUNT(*) AS total FROM usuarios');
    if (existingUsers[0].total > 0) {
      console.log('Ya existe al menos un usuario.');
      return;
    }

    await connection.execute(
      `INSERT INTO usuarios (username, password, nombre_completo, email, rol, activo)
       VALUES (?, ?, ?, ?, 'admin', 1)`,
      ['admin', hashPassword('admin123'), 'Administrador', 'admin@elmercadito.com']
    );

    console.log('Usuario administrador creado (admin / admin123).');
  } catch (error) {
    console.error('Error en seed:', error.message);
    process.exit(1);
  } finally {
    if (connection) await connection.end();
  }
}

seed();