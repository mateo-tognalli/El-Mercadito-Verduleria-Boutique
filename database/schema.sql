CREATE DATABASE IF NOT EXISTS el_mercadito CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE el_mercadito;

CREATE TABLE IF NOT EXISTS usuarios (
  id INT AUTO_INCREMENT PRIMARY KEY,
  username VARCHAR(50) NOT NULL UNIQUE,
  password VARCHAR(255) NOT NULL,
  nombre_completo VARCHAR(150) NOT NULL,
  email VARCHAR(150) NULL,
  rol ENUM('admin', 'empleado', 'cajero') NOT NULL DEFAULT 'admin',
  activo TINYINT(1) NOT NULL DEFAULT 1,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_usuarios_updated (updated_at)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS codigos_recuperacion (
  id INT AUTO_INCREMENT PRIMARY KEY,
  usuario_id INT NOT NULL,
  codigo VARCHAR(10) NOT NULL,
  expira_en DATETIME NOT NULL,
  usado TINYINT(1) NOT NULL DEFAULT 0,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_codrec_updated (updated_at),
  CONSTRAINT fk_codrec_usuario FOREIGN KEY (usuario_id) REFERENCES usuarios(id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS configuracion (
  clave VARCHAR(100) PRIMARY KEY,
  valor TEXT NULL,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_config_updated (updated_at)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS clientes (
  id INT AUTO_INCREMENT PRIMARY KEY,
  nombre VARCHAR(150) NOT NULL,
  telefono VARCHAR(50) NULL,
  direccion VARCHAR(255) NULL,
  cuit_dni VARCHAR(30) NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  deleted_at TIMESTAMP NULL DEFAULT NULL,
  INDEX idx_clientes_nombre (nombre),
  INDEX idx_clientes_updated (updated_at)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS proveedores (
  id INT AUTO_INCREMENT PRIMARY KEY,
  razon_social VARCHAR(150) NOT NULL,
  contacto VARCHAR(120) NULL,
  telefono VARCHAR(50) NULL,
  cuit VARCHAR(30) NULL,
  observaciones TEXT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  deleted_at TIMESTAMP NULL DEFAULT NULL,
  INDEX idx_proveedores_razon (razon_social),
  INDEX idx_proveedores_updated (updated_at)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS productos (
  id INT AUTO_INCREMENT PRIMARY KEY,
  codigo_barras VARCHAR(80) NULL,
  nombre VARCHAR(180) NOT NULL,
  costo DECIMAL(12, 2) NOT NULL DEFAULT 0.00,
  precio_venta DECIMAL(12, 2) NOT NULL DEFAULT 0.00,
  alicuota_iva DECIMAL(5, 2) NOT NULL DEFAULT 21.00,
  stock DECIMAL(12, 3) NOT NULL DEFAULT 0.000,
  stock_minimo DECIMAL(12, 3) NOT NULL DEFAULT 5.000,
  proveedor_id INT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  deleted_at TIMESTAMP NULL DEFAULT NULL,
  INDEX idx_productos_codigo (codigo_barras),
  INDEX idx_productos_nombre (nombre),
  INDEX idx_productos_updated (updated_at),
  CONSTRAINT fk_productos_proveedor FOREIGN KEY (proveedor_id) REFERENCES proveedores(id) ON DELETE SET NULL
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS ventas (
  id INT AUTO_INCREMENT PRIMARY KEY,
  uuid_operacion VARCHAR(36) NULL UNIQUE,
  terminal_id VARCHAR(64) NOT NULL DEFAULT 'CAJA-01',
  cliente_id INT NULL,
  cliente_doc_tipo INT NOT NULL DEFAULT 99,
  cliente_doc_nro VARCHAR(20) NOT NULL DEFAULT '0',
  cliente_condicion_iva INT NULL DEFAULT 5,
  metodo_pago VARCHAR(40) NOT NULL DEFAULT 'Efectivo',
  subtotal DECIMAL(12, 2) NOT NULL DEFAULT 0.00,
  interes_pct DECIMAL(5, 2) NOT NULL DEFAULT 0.00,
  descuento_pct DECIMAL(5, 2) NOT NULL DEFAULT 0.00,
  total DECIMAL(12, 2) NOT NULL DEFAULT 0.00,
  fecha TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_ventas_fecha (fecha),
  INDEX idx_ventas_terminal (terminal_id),
  INDEX idx_ventas_updated (updated_at),
  CONSTRAINT fk_ventas_cliente FOREIGN KEY (cliente_id) REFERENCES clientes(id) ON DELETE SET NULL
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS ventas_detalle (
  id INT AUTO_INCREMENT PRIMARY KEY,
  venta_id INT NOT NULL,
  producto_id INT NOT NULL,
  cantidad DECIMAL(12, 3) NOT NULL,
  costo_unitario DECIMAL(12, 2) NOT NULL DEFAULT 0.00,
  precio_unitario DECIMAL(12, 2) NOT NULL,
  alicuota_iva DECIMAL(5, 2) NOT NULL DEFAULT 21.00,
  subtotal DECIMAL(12, 2) NOT NULL,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_vdet_venta (venta_id),
  INDEX idx_vdet_updated (updated_at),
  CONSTRAINT fk_vdet_venta FOREIGN KEY (venta_id) REFERENCES ventas(id) ON DELETE CASCADE,
  CONSTRAINT fk_vdet_producto FOREIGN KEY (producto_id) REFERENCES productos(id) ON DELETE RESTRICT
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS compras (
  id INT AUTO_INCREMENT PRIMARY KEY,
  uuid_operacion VARCHAR(36) NULL UNIQUE,
  terminal_id VARCHAR(64) NOT NULL DEFAULT 'CAJA-01',
  proveedor_id INT NOT NULL,
  total DECIMAL(12, 2) NOT NULL DEFAULT 0.00,
  observaciones TEXT NULL,
  fecha TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_compras_fecha (fecha),
  INDEX idx_compras_updated (updated_at),
  CONSTRAINT fk_compras_proveedor FOREIGN KEY (proveedor_id) REFERENCES proveedores(id) ON DELETE RESTRICT
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS compras_detalle (
  id INT AUTO_INCREMENT PRIMARY KEY,
  compra_id INT NOT NULL,
  producto_id INT NOT NULL,
  cantidad DECIMAL(12, 3) NOT NULL,
  costo_unitario DECIMAL(12, 2) NOT NULL,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_cdet_compra (compra_id),
  INDEX idx_cdet_updated (updated_at),
  CONSTRAINT fk_cdet_compra FOREIGN KEY (compra_id) REFERENCES compras(id) ON DELETE CASCADE,
  CONSTRAINT fk_cdet_producto FOREIGN KEY (producto_id) REFERENCES productos(id) ON DELETE RESTRICT
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS facturas_arca (
  id INT AUTO_INCREMENT PRIMARY KEY,
  venta_id INT NOT NULL UNIQUE,
  terminal_id VARCHAR(64) NOT NULL,
  pto_vta INT NOT NULL,
  cbte_tipo INT NOT NULL,
  cbte_nro BIGINT NOT NULL,
  cae VARCHAR(32) NOT NULL,
  cae_vto VARCHAR(12) NOT NULL,
  qr_url TEXT NOT NULL,
  resultado VARCHAR(10) NOT NULL DEFAULT 'A',
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_arca_comprobante (pto_vta, cbte_tipo, cbte_nro),
  INDEX idx_arca_updated (updated_at),
  CONSTRAINT fk_arca_venta FOREIGN KEY (venta_id) REFERENCES ventas(id) ON DELETE CASCADE
) ENGINE=InnoDB;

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

INSERT IGNORE INTO configuracion (clave, valor) VALUES
  ('nombre_negocio', 'El Mercadito'),
  ('negocio_cuit', ''),
  ('negocio_direccion', ''),
  ('negocio_telefono', ''),
  ('email_smtp_host', ''),
  ('email_smtp_port', '587'),
  ('email_smtp_user', ''),
  ('email_smtp_pass', ''),
  ('ruta_backup', ''),
  ('arca_entorno', 'homologacion'),
  ('arca_condicion_iva', 'monotributo'),
  ('arca_access_token', ''),
  ('arca_cert_pem', ''),
  ('arca_key_pem', ''),
  ('clave_maestra_recuperacion', 'MERCADITO2026');