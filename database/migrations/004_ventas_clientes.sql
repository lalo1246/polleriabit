ALTER TABLE clientes
  ADD UNIQUE KEY uq_clientes_telefono (negocio_id, telefono);

ALTER TABLE ventas
  ADD COLUMN anulada_at DATETIME NULL AFTER updated_at,
  ADD COLUMN anulada_por_usuario_id BIGINT UNSIGNED NULL AFTER anulada_at,
  ADD KEY idx_ventas_anulada_por (anulada_por_usuario_id),
  ADD CONSTRAINT fk_ventas_anulada_por FOREIGN KEY (anulada_por_usuario_id)
    REFERENCES usuarios (id) ON DELETE RESTRICT ON UPDATE RESTRICT;

ALTER TABLE venta_items
  ADD COLUMN unidad_venta ENUM('kg', 'unidad') NULL AFTER cantidad,
  ADD COLUMN unidades_por_venta DECIMAL(10,3) NULL AFTER unidad_venta;

ALTER TABLE venta_item_componentes
  DROP CHECK chk_componentes_peso,
  CHANGE COLUMN peso_real cantidad DECIMAL(10,3) NOT NULL,
  ADD COLUMN descripcion VARCHAR(200) NULL AFTER producto_id,
  ADD COLUMN unidad_venta ENUM('kg', 'unidad') NULL AFTER cantidad,
  ADD COLUMN unidades_por_venta DECIMAL(10,3) NULL AFTER unidad_venta;

UPDATE venta_item_componentes c
JOIN productos p ON p.negocio_id = c.negocio_id AND p.id = c.producto_id
SET c.descripcion = p.nombre,
    c.unidad_venta = p.unidad_venta,
    c.unidades_por_venta = p.unidades_por_venta
WHERE c.descripcion IS NULL OR c.unidad_venta IS NULL OR c.unidades_por_venta IS NULL;

ALTER TABLE venta_item_componentes
  MODIFY COLUMN descripcion VARCHAR(200) NOT NULL,
  MODIFY COLUMN unidad_venta ENUM('kg', 'unidad') NOT NULL,
  MODIFY COLUMN unidades_por_venta DECIMAL(10,3) NOT NULL,
  ADD CONSTRAINT chk_componentes_cantidad CHECK (cantidad > 0);
