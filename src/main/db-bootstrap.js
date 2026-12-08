const fs = require('fs');
const crypto = require('crypto');
const mysql = require('mysql2/promise');
const { paths } = require('./paths');

function hashPassword(plain) {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(String(plain), salt, 64).toString('hex');
  return `scrypt:${salt}:${hash}`;
}

async function bootstrapDatabase(connConfig) {
  const conn = await mysql.createConnection({
    host: connConfig.host,
    port: connConfig.port,
    user: connConfig.user,
    password: connConfig.password,
    multipleStatements: true
  });

  try {
    const schemaSql = fs.readFileSync(paths.schemaSql, 'utf8');
    await conn.query(schemaSql);
    await conn.query(`USE \`${connConfig.database}\``);

    // Migraciones automáticas para bases de datos existentes
    const alterChecks = [
      { table: 'usuarios', col: 'rol', def: "ENUM('admin','empleado','cajero') NOT NULL DEFAULT 'admin'" },
      { table: 'usuarios', col: 'activo', def: 'TINYINT(1) NOT NULL DEFAULT 1' },
      { table: 'usuarios', col: 'updated_at', def: 'TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP' },
      { table: 'usuarios', col: 'deleted_at', def: 'TIMESTAMP NULL DEFAULT NULL' },
      { table: 'codigos_recuperacion', col: 'updated_at', def: 'TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP' },
      { table: 'configuracion', col: 'updated_at', def: 'TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP' },
      { table: 'clientes', col: 'updated_at', def: 'TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP' },
      { table: 'proveedores', col: 'updated_at', def: 'TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP' },
      { table: 'productos', col: 'alicuota_iva', def: 'DECIMAL(5,2) NOT NULL DEFAULT 21.00' },
      { table: 'productos', col: 'updated_at', def: 'TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP' },
      { table: 'ventas', col: 'uuid_operacion', def: 'VARCHAR(36) NULL' },
      { table: 'ventas', col: 'terminal_id', def: "VARCHAR(64) NOT NULL DEFAULT 'CAJA-01'" },
      { table: 'ventas', col: 'cliente_doc_tipo', def: 'INT NOT NULL DEFAULT 99' },
      { table: 'ventas', col: 'cliente_doc_nro', def: "VARCHAR(20) NOT NULL DEFAULT '0'" },
      { table: 'ventas', col: 'cliente_condicion_iva', def: 'INT NOT NULL DEFAULT 5' },
      { table: 'ventas', col: 'subtotal', def: 'DECIMAL(12,2) NOT NULL DEFAULT 0.00' },
      { table: 'ventas', col: 'interes_pct', def: 'DECIMAL(5,2) NOT NULL DEFAULT 0.00' },
      { table: 'ventas', col: 'descuento_pct', def: 'DECIMAL(5,2) NOT NULL DEFAULT 0.00' },
      { table: 'ventas', col: 'updated_at', def: 'TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP' },
      { table: 'ventas_detalle', col: 'costo_unitario', def: 'DECIMAL(12,2) NOT NULL DEFAULT 0.00' },
      { table: 'ventas_detalle', col: 'alicuota_iva', def: 'DECIMAL(5,2) NOT NULL DEFAULT 21.00' },
      { table: 'ventas_detalle', col: 'updated_at', def: 'TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP' },
      { table: 'compras', col: 'uuid_operacion', def: 'VARCHAR(36) NULL' },
      { table: 'compras', col: 'terminal_id', def: "VARCHAR(64) NOT NULL DEFAULT 'CAJA-01'" },
      { table: 'compras', col: 'updated_at', def: 'TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP' },
      { table: 'compras_detalle', col: 'updated_at', def: 'TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP' },
      { table: 'facturas_arca', col: 'updated_at', def: 'TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP' }
    ];

    for (const item of alterChecks) {
      const [cols] = await conn.query(`SHOW COLUMNS FROM \`${item.table}\` LIKE ?`, [item.col]);
      if (cols.length === 0) {
        await conn.query(`ALTER TABLE \`${item.table}\` ADD COLUMN \`${item.col}\` ${item.def}`);
      }
    }

    // Asegurar que la columna rol acepte 'empleado' en instalaciones anteriores
    await conn.query(`
      ALTER TABLE \`usuarios\`
      MODIFY COLUMN \`rol\` ENUM('admin','empleado','cajero') NOT NULL DEFAULT 'admin'
    `);

    // Asegurar soporte decimal (hasta 3 decimales) en stock de productos
    await conn.query(`
      ALTER TABLE \`productos\`
      MODIFY COLUMN \`stock\` DECIMAL(10,3) NOT NULL DEFAULT 0.000,
      MODIFY COLUMN \`stock_minimo\` DECIMAL(10,3) NOT NULL DEFAULT 5.000
    `);

    // Asegurar índice único en ventas.uuid_operacion y compras.uuid_operacion
    await conn.query("UPDATE `ventas` SET `uuid_operacion` = UUID() WHERE `uuid_operacion` IS NULL OR `uuid_operacion` = ''");
    const [ventasIdx] = await conn.query("SHOW INDEX FROM `ventas` WHERE Column_name = 'uuid_operacion'");
    if (ventasIdx.length === 0) {
      await conn.query('ALTER TABLE `ventas` ADD UNIQUE INDEX `uq_ventas_uuid` (`uuid_operacion`)');
    }

    await conn.query("UPDATE `compras` SET `uuid_operacion` = UUID() WHERE `uuid_operacion` IS NULL OR `uuid_operacion` = ''");
    const [comprasIdx] = await conn.query("SHOW INDEX FROM `compras` WHERE Column_name = 'uuid_operacion'");
    if (comprasIdx.length === 0) {
      await conn.query('ALTER TABLE `compras` ADD UNIQUE INDEX `uq_compras_uuid` (`uuid_operacion`)');
    }

    await conn.query("INSERT IGNORE INTO configuracion (clave, valor) VALUES ('arca_access_token', '')");

    // Asegurar vistas actualizadas
    await conn.query(`
      CREATE OR REPLACE VIEW v_clientes AS
      SELECT * FROM clientes WHERE deleted_at IS NULL;

      CREATE OR REPLACE VIEW v_proveedores AS
      SELECT * FROM proveedores WHERE deleted_at IS NULL;

      CREATE OR REPLACE VIEW v_productos AS
      SELECT p.*, pr.razon_social AS proveedor_nombre
      FROM productos p
      LEFT JOIN proveedores pr ON p.proveedor_id = pr.id
      WHERE p.deleted_at IS NULL;

      CREATE OR REPLACE VIEW v_compras AS
      SELECT c.*, pr.razon_social AS proveedor_nombre
      FROM compras c
      LEFT JOIN proveedores pr ON c.proveedor_id = pr.id;

      CREATE OR REPLACE VIEW v_ventas AS
      SELECT v.*, c.nombre AS cliente_nombre,
             f.cae, f.cae_vto, f.pto_vta, f.cbte_tipo, f.cbte_nro, f.qr_url
      FROM ventas v
      LEFT JOIN clientes c ON v.cliente_id = c.id
      LEFT JOIN facturas_arca f ON f.venta_id = v.id;
    `);

    // Crear usuario admin por defecto si no existe ninguno activo
    const [[{ total }]] = await conn.query('SELECT COUNT(*) AS total FROM usuarios WHERE deleted_at IS NULL');
    if (Number(total) === 0) {
      await conn.query(
        `INSERT INTO usuarios (username, password, nombre_completo, email, rol, activo)
         VALUES ('admin', ?, 'Administrador', 'admin@elmercadito.com', 'admin', 1)`,
        [hashPassword('admin123')]
      );
    }
  } finally {
    await conn.end();
  }
}

module.exports = { bootstrapDatabase };