-- ============================================================
-- SISTEMA DE VENTAS "EL MERCADITO" — Schema SQL
-- Motor: MySQL 8.x | Charset: utf8mb4
-- Generado: 2026-09-07
-- ============================================================

-- Crear la base de datos
CREATE DATABASE IF NOT EXISTS el_mercadito
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE el_mercadito;

-- ============================================================
-- 1. CONFIGURACIÓN DEL SISTEMA
-- Almacena variables globales como pares clave-valor.
-- No usa soft delete (los registros se actualizan, nunca se borran).
-- ============================================================
CREATE TABLE IF NOT EXISTS configuracion (
  id          INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  clave       VARCHAR(100) NOT NULL UNIQUE,
  valor       TEXT,
  descripcion VARCHAR(255),
  created_at  DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at  DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB;

-- ============================================================
-- 2. USUARIOS
-- Un único rol. Login estándar con contraseña hasheada (bcrypt).
-- No usa soft delete (se asume un solo usuario administrador).
-- ============================================================
CREATE TABLE IF NOT EXISTS usuarios (
  id              INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  username        VARCHAR(50)  NOT NULL UNIQUE,
  password        VARCHAR(255) NOT NULL,
  nombre_completo VARCHAR(150) NOT NULL,
  email           VARCHAR(255) NOT NULL,
  created_at      DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at      DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB;

-- ============================================================
-- 3. CÓDIGOS DE RECUPERACIÓN DE CONTRASEÑA
-- Almacena códigos temporales de 6 dígitos con expiración.
-- Se limpian automáticamente tras uso o expiración.
-- ============================================================
CREATE TABLE IF NOT EXISTS codigos_recuperacion (
  id          INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  usuario_id  INT UNSIGNED NOT NULL,
  codigo      CHAR(6)      NOT NULL,
  expira_en   DATETIME     NOT NULL,
  usado       TINYINT(1)   NOT NULL DEFAULT 0,
  created_at  DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,

  INDEX idx_codigo_usuario (usuario_id, codigo),
  INDEX idx_expiracion (expira_en),

  CONSTRAINT fk_codigo_usuario
    FOREIGN KEY (usuario_id) REFERENCES usuarios(id)
    ON DELETE CASCADE
    ON UPDATE CASCADE
) ENGINE=InnoDB;

-- ============================================================
-- 4. CLIENTES
-- Soft delete: deleted_at = NULL → activo.
-- ============================================================
CREATE TABLE IF NOT EXISTS clientes (
  id          INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  nombre      VARCHAR(150) NOT NULL,
  telefono    VARCHAR(30),
  direccion   VARCHAR(255),
  cuit_dni    VARCHAR(20),
  created_at  DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at  DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  deleted_at  DATETIME DEFAULT NULL,

  INDEX idx_clientes_deleted (deleted_at),
  INDEX idx_clientes_cuit (cuit_dni)
) ENGINE=InnoDB;

-- ============================================================
-- 5. PROVEEDORES
-- Soft delete: deleted_at = NULL → activo.
-- ============================================================
CREATE TABLE IF NOT EXISTS proveedores (
  id              INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  razon_social    VARCHAR(200) NOT NULL,
  contacto        VARCHAR(150),
  telefono        VARCHAR(30),
  cuit            VARCHAR(20),
  observaciones   TEXT,
  created_at      DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at      DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  deleted_at      DATETIME DEFAULT NULL,

  INDEX idx_proveedores_deleted (deleted_at),
  INDEX idx_proveedores_cuit (cuit)
) ENGINE=InnoDB;

-- ============================================================
-- 6. PRODUCTOS
-- Soft delete. Cada producto tiene su propio stock_minimo
-- para alertas de stock crítico (default: 5).
-- ============================================================
CREATE TABLE IF NOT EXISTS productos (
  id              INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  codigo_barras   VARCHAR(50),
  nombre          VARCHAR(200) NOT NULL,
  costo           DECIMAL(12, 2) NOT NULL DEFAULT 0.00,
  precio_venta    DECIMAL(12, 2) NOT NULL DEFAULT 0.00,
  stock           DECIMAL(12, 3) NOT NULL DEFAULT 0.000,
  stock_minimo    DECIMAL(12, 3) NOT NULL DEFAULT 5.000,
  proveedor_id    INT UNSIGNED,
  created_at      DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at      DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  deleted_at      DATETIME DEFAULT NULL,

  INDEX idx_productos_deleted (deleted_at),
  INDEX idx_productos_codigo (codigo_barras),
  INDEX idx_productos_nombre (nombre),
  INDEX idx_productos_proveedor (proveedor_id),

  CONSTRAINT fk_producto_proveedor
    FOREIGN KEY (proveedor_id) REFERENCES proveedores(id)
    ON DELETE RESTRICT
    ON UPDATE CASCADE
) ENGINE=InnoDB;

-- ============================================================
-- 7. COMPRAS (Cabecera)
-- Ingreso de mercadería. Soft delete.
-- ============================================================
CREATE TABLE IF NOT EXISTS compras (
  id              INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  fecha           DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  proveedor_id    INT UNSIGNED NOT NULL,
  total           DECIMAL(12, 2) NOT NULL DEFAULT 0.00,
  observaciones   TEXT,
  created_at      DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at      DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  deleted_at      DATETIME DEFAULT NULL,

  INDEX idx_compras_deleted (deleted_at),
  INDEX idx_compras_fecha (fecha),
  INDEX idx_compras_proveedor (proveedor_id),

  CONSTRAINT fk_compra_proveedor
    FOREIGN KEY (proveedor_id) REFERENCES proveedores(id)
    ON DELETE RESTRICT
    ON UPDATE CASCADE
) ENGINE=InnoDB;

-- ============================================================
-- 8. COMPRAS DETALLE
-- Ítems de cada compra. No usa soft delete propio
-- (se anula vía la cabecera).
-- Guarda el costo_unitario al momento de la compra.
-- ============================================================
CREATE TABLE IF NOT EXISTS compras_detalle (
  id              INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  compra_id       INT UNSIGNED   NOT NULL,
  producto_id     INT UNSIGNED   NOT NULL,
  cantidad        DECIMAL(12, 3) NOT NULL,
  costo_unitario  DECIMAL(12, 2) NOT NULL,
  subtotal        DECIMAL(12, 2) GENERATED ALWAYS AS (cantidad * costo_unitario) STORED,

  INDEX idx_compdet_compra (compra_id),
  INDEX idx_compdet_producto (producto_id),

  CONSTRAINT fk_compdet_compra
    FOREIGN KEY (compra_id) REFERENCES compras(id)
    ON DELETE RESTRICT
    ON UPDATE CASCADE,

  CONSTRAINT fk_compdet_producto
    FOREIGN KEY (producto_id) REFERENCES productos(id)
    ON DELETE RESTRICT
    ON UPDATE CASCADE
) ENGINE=InnoDB;

-- ============================================================
-- 9. VENTAS (Cabecera)
-- Salida de mercadería. Soft delete.
-- ============================================================
CREATE TABLE IF NOT EXISTS ventas (
  id              INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  fecha           DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  cliente_id      INT UNSIGNED,
  metodo_pago     ENUM('Efectivo', 'Transferencia') NOT NULL DEFAULT 'Efectivo',
  total           DECIMAL(12, 2) NOT NULL DEFAULT 0.00,
  observaciones   TEXT,
  created_at      DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at      DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  deleted_at      DATETIME DEFAULT NULL,

  INDEX idx_ventas_deleted (deleted_at),
  INDEX idx_ventas_fecha (fecha),
  INDEX idx_ventas_cliente (cliente_id),
  INDEX idx_ventas_metodo (metodo_pago),

  CONSTRAINT fk_venta_cliente
    FOREIGN KEY (cliente_id) REFERENCES clientes(id)
    ON DELETE RESTRICT
    ON UPDATE CASCADE
) ENGINE=InnoDB;

-- ============================================================
-- 10. VENTAS DETALLE
-- Ítems de cada venta. No usa soft delete propio.
-- Guarda el precio_unitario al momento de la venta.
-- ============================================================
CREATE TABLE IF NOT EXISTS ventas_detalle (
  id              INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  venta_id        INT UNSIGNED   NOT NULL,
  producto_id     INT UNSIGNED   NOT NULL,
  cantidad        DECIMAL(12, 3) NOT NULL,
  precio_unitario DECIMAL(12, 2) NOT NULL,
  subtotal        DECIMAL(12, 2) GENERATED ALWAYS AS (cantidad * precio_unitario) STORED,

  INDEX idx_ventdet_venta (venta_id),
  INDEX idx_ventdet_producto (producto_id),

  CONSTRAINT fk_ventdet_venta
    FOREIGN KEY (venta_id) REFERENCES ventas(id)
    ON DELETE RESTRICT
    ON UPDATE CASCADE,

  CONSTRAINT fk_ventdet_producto
    FOREIGN KEY (producto_id) REFERENCES productos(id)
    ON DELETE RESTRICT
    ON UPDATE CASCADE
) ENGINE=InnoDB;


-- ============================================================
-- VISTAS — Filtran registros activos (deleted_at IS NULL)
-- Usar estas vistas en las queries de la aplicación para
-- evitar olvidar el filtro de soft delete.
-- ============================================================

CREATE OR REPLACE VIEW v_clientes AS
  SELECT id, nombre, telefono, direccion, cuit_dni, created_at, updated_at
  FROM clientes
  WHERE deleted_at IS NULL;

CREATE OR REPLACE VIEW v_proveedores AS
  SELECT id, razon_social, contacto, telefono, cuit, observaciones, created_at, updated_at
  FROM proveedores
  WHERE deleted_at IS NULL;

CREATE OR REPLACE VIEW v_productos AS
  SELECT p.id, p.codigo_barras, p.nombre, p.costo, p.precio_venta,
         p.stock, p.stock_minimo, p.proveedor_id,
         prov.razon_social AS proveedor_nombre,
         p.created_at, p.updated_at
  FROM productos p
  LEFT JOIN proveedores prov ON p.proveedor_id = prov.id
  WHERE p.deleted_at IS NULL;

CREATE OR REPLACE VIEW v_compras AS
  SELECT c.id, c.fecha, c.proveedor_id,
         prov.razon_social AS proveedor_nombre,
         c.total, c.observaciones, c.created_at
  FROM compras c
  INNER JOIN proveedores prov ON c.proveedor_id = prov.id
  WHERE c.deleted_at IS NULL;

CREATE OR REPLACE VIEW v_ventas AS
  SELECT v.id, v.fecha, v.cliente_id,
         cli.nombre AS cliente_nombre,
         v.metodo_pago, v.total, v.observaciones, v.created_at
  FROM ventas v
  LEFT JOIN clientes cli ON v.cliente_id = cli.id
  WHERE v.deleted_at IS NULL;

CREATE OR REPLACE VIEW v_ventas_con_detalle AS
  SELECT v.id AS venta_id, v.fecha, v.cliente_id,
         cli.nombre AS cliente_nombre,
         v.metodo_pago, v.total AS venta_total,
         vd.id AS detalle_id, vd.producto_id,
         p.nombre AS producto_nombre, p.codigo_barras,
         vd.cantidad, vd.precio_unitario, vd.subtotal
  FROM ventas v
  LEFT JOIN clientes cli ON v.cliente_id = cli.id
  INNER JOIN ventas_detalle vd ON v.id = vd.venta_id
  INNER JOIN productos p ON vd.producto_id = p.id
  WHERE v.deleted_at IS NULL;


-- ============================================================
-- DATOS INICIALES — Configuración del Sistema
-- ============================================================

INSERT INTO configuracion (clave, valor, descripcion) VALUES
  ('nombre_negocio', 'El Mercadito - Verdulería Boutique', 'Nombre del negocio que se muestra en la interfaz'),
  ('ruta_backup', '', 'Ruta de la carpeta de Google Drive donde se guardan los backups'),
  ('email_smtp_host', 'smtp.gmail.com', 'Host del servidor SMTP para envío de emails'),
  ('email_smtp_port', '587', 'Puerto del servidor SMTP'),
  ('email_smtp_user', '', 'Dirección de email del remitente (SMTP)'),
  ('email_smtp_pass', '', 'Contraseña o App Password del email SMTP'),
  ('codigo_recuperacion_minutos', '10', 'Minutos de validez del código de recuperación')
ON DUPLICATE KEY UPDATE valor = VALUES(valor);

-- ============================================================
-- NOTA: El usuario administrador se crea mediante el script
-- database/seed.js que genera el hash bcrypt de la contraseña.
-- Ejecutar: node database/seed.js
-- ============================================================
