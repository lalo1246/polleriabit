CREATE TABLE IF NOT EXISTS proveedores (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  negocio_id BIGINT UNSIGNED NOT NULL,
  nombre VARCHAR(120) NOT NULL,
  telefono VARCHAR(40) NULL,
  observaciones TEXT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_proveedores_scope (negocio_id, id),
  KEY idx_proveedores_nombre (negocio_id, nombre),
  CONSTRAINT fk_proveedores_negocio FOREIGN KEY (negocio_id)
    REFERENCES negocios (id) ON DELETE RESTRICT ON UPDATE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

ALTER TABLE compras
  ADD COLUMN proveedor_id BIGINT UNSIGNED NULL AFTER negocio_id,
  ADD COLUMN presentacion ENUM('kg', 'unidad', 'caja', 'maple') NULL AFTER insumo_id,
  ADD COLUMN cantidad_envases DECIMAL(10,3) NULL AFTER presentacion,
  ADD COLUMN contenido_por_envase DECIMAL(10,3) NULL AFTER cantidad_envases,
  ADD COLUMN unidad_base ENUM('kg', 'unidad') NULL AFTER cantidad,
  ADD COLUMN costo_unitario_base DECIMAL(10,4) NULL AFTER costo_total,
  ADD COLUMN estado ENUM('confirmada', 'anulada') NOT NULL DEFAULT 'confirmada' AFTER costo_unitario_base,
  ADD COLUMN anulada_at DATETIME NULL AFTER estado,
  ADD COLUMN anulada_por_usuario_id BIGINT UNSIGNED NULL AFTER anulada_at;

UPDATE compras c
JOIN insumos i ON i.negocio_id = c.negocio_id AND i.id = c.insumo_id
SET c.unidad_base = CASE WHEN i.unidad IN ('unidad', 'maple') THEN 'unidad' ELSE 'kg' END,
    c.presentacion = CASE WHEN i.unidad IN ('unidad', 'maple') THEN 'unidad' ELSE 'kg' END,
    c.cantidad_envases = c.cantidad,
    c.contenido_por_envase = 1.000,
    c.costo_unitario_base = ROUND(c.costo_total / c.cantidad, 4)
WHERE c.unidad_base IS NULL;

ALTER TABLE compras
  MODIFY COLUMN presentacion ENUM('kg', 'unidad', 'caja', 'maple') NOT NULL,
  MODIFY COLUMN cantidad_envases DECIMAL(10,3) NOT NULL,
  MODIFY COLUMN contenido_por_envase DECIMAL(10,3) NOT NULL,
  MODIFY COLUMN unidad_base ENUM('kg', 'unidad') NOT NULL,
  MODIFY COLUMN costo_unitario_base DECIMAL(10,4) NOT NULL,
  ADD KEY idx_compras_proveedor (negocio_id, proveedor_id),
  ADD KEY idx_compras_anulada_por (anulada_por_usuario_id),
  ADD CONSTRAINT fk_compras_proveedor FOREIGN KEY (negocio_id, proveedor_id)
    REFERENCES proveedores (negocio_id, id) ON DELETE RESTRICT ON UPDATE RESTRICT,
  ADD CONSTRAINT fk_compras_anulada_por FOREIGN KEY (anulada_por_usuario_id)
    REFERENCES usuarios (id) ON DELETE RESTRICT ON UPDATE RESTRICT,
  ADD CONSTRAINT chk_compras_envases CHECK (cantidad_envases > 0),
  ADD CONSTRAINT chk_compras_contenido CHECK (contenido_por_envase > 0),
  ADD CONSTRAINT chk_compras_costo_unitario CHECK (costo_unitario_base >= 0);

ALTER TABLE venta_items
  ADD COLUMN insumo_id BIGINT UNSIGNED NULL AFTER promo_id,
  ADD KEY idx_venta_items_insumo (negocio_id, insumo_id),
  ADD CONSTRAINT fk_venta_items_insumo FOREIGN KEY (negocio_id, insumo_id)
    REFERENCES insumos (negocio_id, id) ON DELETE RESTRICT ON UPDATE RESTRICT;

UPDATE venta_items vi
JOIN productos p ON p.negocio_id = vi.negocio_id AND p.id = vi.producto_id
SET vi.insumo_id = p.insumo_id
WHERE vi.tipo = 'producto' AND vi.insumo_id IS NULL;

ALTER TABLE venta_item_componentes
  ADD COLUMN insumo_id BIGINT UNSIGNED NULL AFTER producto_id,
  ADD KEY idx_componentes_insumo (negocio_id, insumo_id),
  ADD CONSTRAINT fk_componentes_insumo FOREIGN KEY (negocio_id, insumo_id)
    REFERENCES insumos (negocio_id, id) ON DELETE RESTRICT ON UPDATE RESTRICT;

UPDATE venta_item_componentes vc
JOIN productos p ON p.negocio_id = vc.negocio_id AND p.id = vc.producto_id
SET vc.insumo_id = p.insumo_id
WHERE vc.insumo_id IS NULL;
