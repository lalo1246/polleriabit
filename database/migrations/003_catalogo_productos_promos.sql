CREATE TABLE IF NOT EXISTS catalogo_productos (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  nombre VARCHAR(150) NOT NULL,
  unidad_venta ENUM('kg', 'unidad') NOT NULL,
  unidades_que_descuenta DECIMAL(10,3) NOT NULL DEFAULT 1.000,
  insumo_sugerido VARCHAR(120) NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_catalogo_productos_nombre (nombre),
  CONSTRAINT chk_catalogo_productos_unidades CHECK (unidades_que_descuenta > 0)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT INTO catalogo_productos (nombre, unidad_venta, unidades_que_descuenta, insumo_sugerido) VALUES
  ('Pollo entero', 'kg', 1.000, 'Pollo'),
  ('Pechuga', 'kg', 1.000, 'Pollo'),
  ('Pata muslo', 'kg', 1.000, 'Pollo'),
  ('Alitas', 'kg', 1.000, 'Pollo'),
  ('Suprema', 'kg', 1.000, 'Pollo'),
  ('Patitas', 'kg', 1.000, 'Patitas'),
  ('Milanesas de pollo', 'kg', 1.000, 'Pollo'),
  ('Menudos', 'kg', 1.000, 'Pollo'),
  ('Huevo unidad', 'unidad', 1.000, 'Huevo'),
  ('Huevo media docena', 'unidad', 6.000, 'Huevo'),
  ('Huevo docena', 'unidad', 12.000, 'Huevo'),
  ('Huevo maple', 'unidad', 30.000, 'Huevo');

ALTER TABLE productos
  MODIFY COLUMN precio DECIMAL(10,2) NULL DEFAULT NULL,
  ADD COLUMN catalogo_producto_id BIGINT UNSIGNED NULL AFTER insumo_id,
  ADD COLUMN unidades_por_venta DECIMAL(10,3) NOT NULL DEFAULT 1.000 AFTER catalogo_producto_id,
  ADD COLUMN creado_por_usuario_id BIGINT UNSIGNED NULL AFTER activo,
  ADD COLUMN modificado_por_usuario_id BIGINT UNSIGNED NULL AFTER creado_por_usuario_id,
  ADD UNIQUE KEY uq_productos_catalogo (negocio_id, catalogo_producto_id),
  ADD KEY idx_productos_catalogo (catalogo_producto_id),
  ADD KEY idx_productos_creado_por (creado_por_usuario_id),
  ADD KEY idx_productos_modificado_por (modificado_por_usuario_id),
  ADD CONSTRAINT fk_productos_catalogo FOREIGN KEY (catalogo_producto_id)
    REFERENCES catalogo_productos (id) ON DELETE RESTRICT ON UPDATE RESTRICT,
  ADD CONSTRAINT fk_productos_creado_por FOREIGN KEY (creado_por_usuario_id)
    REFERENCES usuarios (id) ON DELETE RESTRICT ON UPDATE RESTRICT,
  ADD CONSTRAINT fk_productos_modificado_por FOREIGN KEY (modificado_por_usuario_id)
    REFERENCES usuarios (id) ON DELETE RESTRICT ON UPDATE RESTRICT,
  ADD CONSTRAINT chk_productos_unidades_por_venta CHECK (unidades_por_venta > 0);

ALTER TABLE promos
  ADD COLUMN creado_por_usuario_id BIGINT UNSIGNED NULL AFTER activo,
  ADD COLUMN modificado_por_usuario_id BIGINT UNSIGNED NULL AFTER creado_por_usuario_id,
  ADD KEY idx_promos_creado_por (creado_por_usuario_id),
  ADD KEY idx_promos_modificado_por (modificado_por_usuario_id),
  ADD CONSTRAINT fk_promos_creado_por FOREIGN KEY (creado_por_usuario_id)
    REFERENCES usuarios (id) ON DELETE RESTRICT ON UPDATE RESTRICT,
  ADD CONSTRAINT fk_promos_modificado_por FOREIGN KEY (modificado_por_usuario_id)
    REFERENCES usuarios (id) ON DELETE RESTRICT ON UPDATE RESTRICT;
