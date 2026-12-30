CREATE TABLE IF NOT EXISTS negocios (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  nombre VARCHAR(120) NOT NULL,
  estado ENUM('activo', 'suspendido') NOT NULL DEFAULT 'activo',
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS usuarios (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  negocio_id BIGINT UNSIGNED NULL,
  nombre VARCHAR(120) NOT NULL,
  email VARCHAR(190) NOT NULL,
  password_hash VARCHAR(255) NOT NULL,
  rol ENUM('superadmin', 'dueno', 'empleado') NOT NULL,
  activo TINYINT(1) NOT NULL DEFAULT 1,
  telegram_user_id BIGINT UNSIGNED NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_usuarios_scope (negocio_id, id),
  UNIQUE KEY uq_usuarios_email (email),
  UNIQUE KEY uq_usuarios_telegram (telegram_user_id),
  CONSTRAINT fk_usuarios_negocio FOREIGN KEY (negocio_id)
    REFERENCES negocios (id) ON DELETE RESTRICT ON UPDATE RESTRICT,
  CONSTRAINT chk_usuarios_rol_negocio CHECK (
    (rol = 'superadmin' AND negocio_id IS NULL)
    OR (rol <> 'superadmin' AND negocio_id IS NOT NULL)
  )
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS clientes (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  negocio_id BIGINT UNSIGNED NOT NULL,
  nombre VARCHAR(150) NOT NULL,
  alias VARCHAR(80) NULL,
  telefono VARCHAR(40) NULL,
  direccion VARCHAR(255) NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_clientes_scope (negocio_id, id),
  CONSTRAINT fk_clientes_negocio FOREIGN KEY (negocio_id)
    REFERENCES negocios (id) ON DELETE RESTRICT ON UPDATE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS insumos (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  negocio_id BIGINT UNSIGNED NOT NULL,
  nombre VARCHAR(120) NOT NULL,
  unidad ENUM('kg', 'unidad', 'caja', 'maple') NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_insumos_scope (negocio_id, id),
  UNIQUE KEY uq_insumos_nombre (negocio_id, nombre),
  CONSTRAINT fk_insumos_negocio FOREIGN KEY (negocio_id)
    REFERENCES negocios (id) ON DELETE RESTRICT ON UPDATE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS productos (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  negocio_id BIGINT UNSIGNED NOT NULL,
  nombre VARCHAR(150) NOT NULL,
  unidad_venta ENUM('kg', 'unidad') NOT NULL,
  precio DECIMAL(10,2) NOT NULL,
  insumo_id BIGINT UNSIGNED NULL,
  activo TINYINT(1) NOT NULL DEFAULT 1,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_productos_scope (negocio_id, id),
  UNIQUE KEY uq_productos_nombre (negocio_id, nombre),
  CONSTRAINT fk_productos_negocio FOREIGN KEY (negocio_id)
    REFERENCES negocios (id) ON DELETE RESTRICT ON UPDATE RESTRICT,
  CONSTRAINT fk_productos_insumo FOREIGN KEY (negocio_id, insumo_id)
    REFERENCES insumos (negocio_id, id) ON DELETE RESTRICT ON UPDATE RESTRICT,
  CONSTRAINT chk_productos_precio CHECK (precio >= 0)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS promos (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  negocio_id BIGINT UNSIGNED NOT NULL,
  nombre VARCHAR(150) NOT NULL,
  precio DECIMAL(10,2) NOT NULL,
  activo TINYINT(1) NOT NULL DEFAULT 1,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_promos_scope (negocio_id, id),
  UNIQUE KEY uq_promos_nombre (negocio_id, nombre),
  CONSTRAINT fk_promos_negocio FOREIGN KEY (negocio_id)
    REFERENCES negocios (id) ON DELETE RESTRICT ON UPDATE RESTRICT,
  CONSTRAINT chk_promos_precio CHECK (precio >= 0)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS promo_items (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  negocio_id BIGINT UNSIGNED NOT NULL,
  promo_id BIGINT UNSIGNED NOT NULL,
  producto_id BIGINT UNSIGNED NOT NULL,
  cantidad DECIMAL(10,3) NOT NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uq_promo_items_scope (negocio_id, id),
  UNIQUE KEY uq_promo_items_promo_producto (negocio_id, promo_id, producto_id),
  CONSTRAINT fk_promo_items_negocio FOREIGN KEY (negocio_id)
    REFERENCES negocios (id) ON DELETE RESTRICT ON UPDATE RESTRICT,
  CONSTRAINT fk_promo_items_promo FOREIGN KEY (negocio_id, promo_id)
    REFERENCES promos (negocio_id, id) ON DELETE RESTRICT ON UPDATE RESTRICT,
  CONSTRAINT fk_promo_items_producto FOREIGN KEY (negocio_id, producto_id)
    REFERENCES productos (negocio_id, id) ON DELETE RESTRICT ON UPDATE RESTRICT,
  CONSTRAINT chk_promo_items_cantidad CHECK (cantidad > 0)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS compras (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  negocio_id BIGINT UNSIGNED NOT NULL,
  fecha DATETIME NOT NULL,
  insumo_id BIGINT UNSIGNED NOT NULL,
  cantidad DECIMAL(10,3) NOT NULL,
  costo_total DECIMAL(10,2) NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_compras_scope (negocio_id, id),
  KEY idx_compras_fecha (negocio_id, fecha),
  CONSTRAINT fk_compras_negocio FOREIGN KEY (negocio_id)
    REFERENCES negocios (id) ON DELETE RESTRICT ON UPDATE RESTRICT,
  CONSTRAINT fk_compras_insumo FOREIGN KEY (negocio_id, insumo_id)
    REFERENCES insumos (negocio_id, id) ON DELETE RESTRICT ON UPDATE RESTRICT,
  CONSTRAINT chk_compras_cantidad CHECK (cantidad > 0),
  CONSTRAINT chk_compras_costo CHECK (costo_total >= 0)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS zonas_envio (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  negocio_id BIGINT UNSIGNED NOT NULL,
  nombre VARCHAR(120) NOT NULL,
  pago_cadete DECIMAL(10,2) NOT NULL DEFAULT 0.00,
  adicional_cliente DECIMAL(10,2) NOT NULL DEFAULT 0.00,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_zonas_envio_scope (negocio_id, id),
  UNIQUE KEY uq_zonas_envio_nombre (negocio_id, nombre),
  CONSTRAINT fk_zonas_envio_negocio FOREIGN KEY (negocio_id)
    REFERENCES negocios (id) ON DELETE RESTRICT ON UPDATE RESTRICT,
  CONSTRAINT chk_zonas_pago_cadete CHECK (pago_cadete >= 0),
  CONSTRAINT chk_zonas_adicional CHECK (adicional_cliente >= 0)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS cadetes (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  negocio_id BIGINT UNSIGNED NOT NULL,
  nombre VARCHAR(120) NOT NULL,
  activo TINYINT(1) NOT NULL DEFAULT 1,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_cadetes_scope (negocio_id, id),
  UNIQUE KEY uq_cadetes_nombre (negocio_id, nombre),
  CONSTRAINT fk_cadetes_negocio FOREIGN KEY (negocio_id)
    REFERENCES negocios (id) ON DELETE RESTRICT ON UPDATE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS contadores_pedidos (
  negocio_id BIGINT UNSIGNED NOT NULL,
  ultimo_numero INT UNSIGNED NOT NULL,
  PRIMARY KEY (negocio_id),
  CONSTRAINT fk_contadores_negocio FOREIGN KEY (negocio_id)
    REFERENCES negocios (id) ON DELETE RESTRICT ON UPDATE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS ventas (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  negocio_id BIGINT UNSIGNED NOT NULL,
  numero_pedido INT UNSIGNED NOT NULL,
  cliente_id BIGINT UNSIGNED NULL,
  usuario_id BIGINT UNSIGNED NULL,
  origen ENUM('telegram', 'web') NOT NULL,
  estado ENUM('confirmada', 'anulada') NOT NULL DEFAULT 'confirmada',
  medio_pago ENUM('efectivo', 'transferencia', 'sin_definir') NOT NULL DEFAULT 'sin_definir',
  subtotal DECIMAL(10,2) NOT NULL DEFAULT 0.00,
  adicional_envio DECIMAL(10,2) NOT NULL DEFAULT 0.00,
  total DECIMAL(10,2) NOT NULL DEFAULT 0.00,
  zona_id BIGINT UNSIGNED NULL,
  cadete_id BIGINT UNSIGNED NULL,
  pago_cadete DECIMAL(10,2) NOT NULL DEFAULT 0.00,
  texto_transcripto TEXT NULL,
  telegram_update_id BIGINT UNSIGNED NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_ventas_scope (negocio_id, id),
  UNIQUE KEY uq_ventas_pedido (negocio_id, numero_pedido),
  UNIQUE KEY uq_ventas_telegram_update (telegram_update_id),
  KEY idx_ventas_fecha (negocio_id, created_at),
  CONSTRAINT fk_ventas_negocio FOREIGN KEY (negocio_id)
    REFERENCES negocios (id) ON DELETE RESTRICT ON UPDATE RESTRICT,
  CONSTRAINT fk_ventas_cliente FOREIGN KEY (negocio_id, cliente_id)
    REFERENCES clientes (negocio_id, id) ON DELETE RESTRICT ON UPDATE RESTRICT,
  CONSTRAINT fk_ventas_usuario FOREIGN KEY (negocio_id, usuario_id)
    REFERENCES usuarios (negocio_id, id) ON DELETE RESTRICT ON UPDATE RESTRICT,
  CONSTRAINT fk_ventas_zona FOREIGN KEY (negocio_id, zona_id)
    REFERENCES zonas_envio (negocio_id, id) ON DELETE RESTRICT ON UPDATE RESTRICT,
  CONSTRAINT fk_ventas_cadete FOREIGN KEY (negocio_id, cadete_id)
    REFERENCES cadetes (negocio_id, id) ON DELETE RESTRICT ON UPDATE RESTRICT,
  CONSTRAINT chk_ventas_totales CHECK (
    subtotal >= 0 AND adicional_envio >= 0 AND pago_cadete >= 0 AND total = subtotal + adicional_envio
  )
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS venta_items (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  negocio_id BIGINT UNSIGNED NOT NULL,
  venta_id BIGINT UNSIGNED NOT NULL,
  tipo ENUM('producto', 'promo') NOT NULL,
  producto_id BIGINT UNSIGNED NULL,
  promo_id BIGINT UNSIGNED NULL,
  descripcion VARCHAR(200) NOT NULL,
  cantidad DECIMAL(10,3) NOT NULL,
  precio_unitario DECIMAL(10,2) NOT NULL,
  importe DECIMAL(10,2) NOT NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uq_venta_items_scope (negocio_id, id),
  KEY idx_venta_items_venta (negocio_id, venta_id),
  CONSTRAINT fk_venta_items_negocio FOREIGN KEY (negocio_id)
    REFERENCES negocios (id) ON DELETE RESTRICT ON UPDATE RESTRICT,
  CONSTRAINT fk_venta_items_venta FOREIGN KEY (negocio_id, venta_id)
    REFERENCES ventas (negocio_id, id) ON DELETE RESTRICT ON UPDATE RESTRICT,
  CONSTRAINT fk_venta_items_producto FOREIGN KEY (negocio_id, producto_id)
    REFERENCES productos (negocio_id, id) ON DELETE RESTRICT ON UPDATE RESTRICT,
  CONSTRAINT fk_venta_items_promo FOREIGN KEY (negocio_id, promo_id)
    REFERENCES promos (negocio_id, id) ON DELETE RESTRICT ON UPDATE RESTRICT,
  CONSTRAINT chk_venta_items_origen CHECK (
    (tipo = 'producto' AND producto_id IS NOT NULL AND promo_id IS NULL)
    OR (tipo = 'promo' AND promo_id IS NOT NULL AND producto_id IS NULL)
  ),
  CONSTRAINT chk_venta_items_valores CHECK (
    cantidad > 0 AND precio_unitario >= 0 AND importe >= 0
  )
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS venta_item_componentes (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  negocio_id BIGINT UNSIGNED NOT NULL,
  venta_item_id BIGINT UNSIGNED NOT NULL,
  producto_id BIGINT UNSIGNED NOT NULL,
  peso_real DECIMAL(10,3) NOT NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uq_componentes_scope (negocio_id, id),
  KEY idx_componentes_item (negocio_id, venta_item_id),
  CONSTRAINT fk_componentes_negocio FOREIGN KEY (negocio_id)
    REFERENCES negocios (id) ON DELETE RESTRICT ON UPDATE RESTRICT,
  CONSTRAINT fk_componentes_item FOREIGN KEY (negocio_id, venta_item_id)
    REFERENCES venta_items (negocio_id, id) ON DELETE RESTRICT ON UPDATE RESTRICT,
  CONSTRAINT fk_componentes_producto FOREIGN KEY (negocio_id, producto_id)
    REFERENCES productos (negocio_id, id) ON DELETE RESTRICT ON UPDATE RESTRICT,
  CONSTRAINT chk_componentes_peso CHECK (peso_real > 0)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS pagos_cadete (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  negocio_id BIGINT UNSIGNED NOT NULL,
  fecha DATETIME NOT NULL,
  cadete_id BIGINT UNSIGNED NOT NULL,
  monto DECIMAL(10,2) NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_pagos_cadete_scope (negocio_id, id),
  KEY idx_pagos_cadete_fecha (negocio_id, fecha),
  CONSTRAINT fk_pagos_cadete_negocio FOREIGN KEY (negocio_id)
    REFERENCES negocios (id) ON DELETE RESTRICT ON UPDATE RESTRICT,
  CONSTRAINT fk_pagos_cadete_cadete FOREIGN KEY (negocio_id, cadete_id)
    REFERENCES cadetes (negocio_id, id) ON DELETE RESTRICT ON UPDATE RESTRICT,
  CONSTRAINT chk_pagos_cadete_monto CHECK (monto >= 0)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

DROP TRIGGER IF EXISTS trg_ventas_numero_pedido;
CREATE TRIGGER trg_ventas_numero_pedido
BEFORE INSERT ON ventas
FOR EACH ROW
BEGIN
  INSERT INTO contadores_pedidos (negocio_id, ultimo_numero)
  VALUES (NEW.negocio_id, LAST_INSERT_ID(1))
  ON DUPLICATE KEY UPDATE ultimo_numero = LAST_INSERT_ID(ultimo_numero + 1);
  SET NEW.numero_pedido = LAST_INSERT_ID();
END;
