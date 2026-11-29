// ============================================================
// database/seed.js
// Script para inicializar la base de datos con el usuario admin.
// Ejecutar: npm run seed
// ============================================================

const mysql = require('mysql2/promise');
const path = require('path');

// Cargar variables de entorno desde la raíz del proyecto
require('dotenv').config({ path: path.resolve(__dirname, '..', '.env') });

async function seed() {
  let connection;

  try {
    connection = await mysql.createConnection({
      host: process.env.DB_HOST || 'localhost',
      port: parseInt(process.env.DB_PORT, 10) || 3306,
      user: process.env.DB_USER || 'root',
      password: process.env.DB_PASSWORD || '',
      database: process.env.DB_NAME || 'el_mercadito',
    });

    console.log('✔ Conectado a MySQL.');

    // Verificar si ya existe un usuario
    const [existingUsers] = await connection.execute(
      'SELECT COUNT(*) AS total FROM usuarios'
    );

    if (existingUsers[0].total > 0) {
      console.log('⚠ Ya existe al menos un usuario. No se creará otro.');
      console.log('  Si querés resetear el admin, eliminalo manualmente primero.');
      return;
    }

    // Crear usuario administrador
    const username = 'admin';
    const password = 'admin123';

    await connection.execute(
      `INSERT INTO usuarios (username, password, nombre_completo, email)
       VALUES (?, ?, ?, ?)`,
      [username, password, 'Administrador', 'admin@elmercadito.com']
    );

    console.log('✔ Usuario administrador creado exitosamente.');
    console.log(`  Usuario:    ${username}`);
    console.log(`  Contraseña: ${password}`);

  } catch (error) {
    console.error('✖ Error al ejecutar el seed:', error.message);
    process.exit(1);
  } finally {
    if (connection) {
      await connection.end();
      console.log('✔ Conexión cerrada.');
    }
  }
}

seed();
