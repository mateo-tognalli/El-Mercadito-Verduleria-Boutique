// ============================================================
// database/migration-comprobantes.js
// Migración: agrega columnas subtotal, interes_pct, descuento_pct
// a la tabla ventas para soportar comprobantes con desglose.
//
// Ejecutar: node database/migration-comprobantes.js
// ============================================================

const mysql = require('mysql2/promise');
const path = require('path');

require('dotenv').config({ path: path.resolve(__dirname, '..', '.env') });

async function migrate() {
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

    // Verificar si las columnas ya existen
    const [columns] = await connection.execute(
      `SELECT COLUMN_NAME FROM INFORMATION_SCHEMA.COLUMNS
       WHERE TABLE_SCHEMA = ? AND TABLE_NAME = 'ventas'
       AND COLUMN_NAME IN ('subtotal', 'interes_pct', 'descuento_pct')`,
      [process.env.DB_NAME || 'el_mercadito']
    );

    const existingCols = columns.map(c => c.COLUMN_NAME);

    if (existingCols.length === 3) {
      console.log('⚠ Las columnas ya existen. Migración no necesaria.');
      return;
    }

    console.log('📦 Ejecutando migración...');

    // Agregar columnas una por una (por si alguna ya existe)
    if (!existingCols.includes('subtotal')) {
      await connection.execute(
        `ALTER TABLE ventas ADD COLUMN subtotal DECIMAL(12,2) NOT NULL DEFAULT 0.00 AFTER metodo_pago`
      );
      console.log('  ✔ Columna "subtotal" agregada.');
    }

    if (!existingCols.includes('interes_pct')) {
      await connection.execute(
        `ALTER TABLE ventas ADD COLUMN interes_pct DECIMAL(5,2) NOT NULL DEFAULT 0.00 AFTER subtotal`
      );
      console.log('  ✔ Columna "interes_pct" agregada.');
    }

    if (!existingCols.includes('descuento_pct')) {
      await connection.execute(
        `ALTER TABLE ventas ADD COLUMN descuento_pct DECIMAL(5,2) NOT NULL DEFAULT 0.00 AFTER interes_pct`
      );
      console.log('  ✔ Columna "descuento_pct" agregada.');
    }

    // Actualizar las ventas existentes: subtotal = total (ya que no tenían interés/descuento)
    await connection.execute(
      `UPDATE ventas SET subtotal = total WHERE subtotal = 0`
    );
    console.log('  ✔ Ventas existentes actualizadas (subtotal = total).');

    // Actualizar la vista v_ventas para incluir las nuevas columnas
    await connection.execute(`
      CREATE OR REPLACE VIEW v_ventas AS
        SELECT v.id, v.fecha, v.cliente_id,
               cli.nombre AS cliente_nombre,
               v.metodo_pago, v.subtotal, v.interes_pct, v.descuento_pct,
               v.total, v.observaciones, v.created_at
        FROM ventas v
        LEFT JOIN clientes cli ON v.cliente_id = cli.id
        WHERE v.deleted_at IS NULL
    `);
    console.log('  ✔ Vista "v_ventas" actualizada.');

    // Actualizar la vista v_ventas_con_detalle
    await connection.execute(`
      CREATE OR REPLACE VIEW v_ventas_con_detalle AS
        SELECT v.id AS venta_id, v.fecha, v.cliente_id,
               cli.nombre AS cliente_nombre,
               v.metodo_pago, v.subtotal AS venta_subtotal,
               v.interes_pct, v.descuento_pct,
               v.total AS venta_total,
               vd.id AS detalle_id, vd.producto_id,
               p.nombre AS producto_nombre, p.codigo_barras,
               vd.cantidad, vd.precio_unitario,
               vd.subtotal AS detalle_subtotal
        FROM ventas v
        LEFT JOIN clientes cli ON v.cliente_id = cli.id
        INNER JOIN ventas_detalle vd ON v.id = vd.venta_id
        INNER JOIN productos p ON vd.producto_id = p.id
        WHERE v.deleted_at IS NULL
    `);
    console.log('  ✔ Vista "v_ventas_con_detalle" actualizada.');

    console.log('');
    console.log('═══════════════════════════════════════════════');
    console.log('  ✔ MIGRACIÓN COMPLETADA EXITOSAMENTE');
    console.log('═══════════════════════════════════════════════');

  } catch (error) {
    console.error('✖ Error en la migración:', error.message);
    process.exit(1);
  } finally {
    if (connection) {
      await connection.end();
      console.log('✔ Conexión cerrada.');
    }
  }
}

migrate();
