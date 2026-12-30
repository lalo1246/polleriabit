-- Datos de ejemplo solo para desarrollo. No usar en producción.
USE `polleriabit`;

INSERT INTO negocios (id, nombre, estado) VALUES
  (1, 'Pollería La Parada', 'activo');

INSERT INTO insumos (id, negocio_id, nombre, unidad) VALUES
  (1, 1, 'Pollo entero', 'kg'),
  (2, 1, 'Patitas', 'kg'),
  (3, 1, 'Huevos', 'unidad'),
  (4, 1, 'Alitas', 'kg'),
  (5, 1, 'Pata muslo', 'kg'),
  (6, 1, 'Milanesas', 'unidad');

INSERT INTO productos (id, negocio_id, nombre, unidad_venta, precio, insumo_id, activo) VALUES
  (1, 1, 'Pollo entero', 'kg', 4500.00, 1, 1),
  (2, 1, 'Patitas', 'kg', 3200.00, 2, 1),
  (3, 1, 'Huevos', 'unidad', 250.00, 3, 1),
  (4, 1, 'Alitas', 'kg', 3800.00, 4, 1),
  (5, 1, 'Pata muslo', 'kg', 4200.00, 5, 1),
  (6, 1, 'Milanesas', 'unidad', 1200.00, 6, 1);

INSERT INTO promos (id, negocio_id, nombre, precio, activo) VALUES
  (1, 1, 'Combo Pollo + Patitas', 12000.00, 1),
  (2, 1, 'Combo Alitas + Pata Muslo', 9500.00, 1);

INSERT INTO promo_items (negocio_id, promo_id, producto_id, cantidad) VALUES
  (1, 1, 1, 2.000),
  (1, 1, 2, 1.000),
  (1, 2, 4, 1.000),
  (1, 2, 5, 1.000);

INSERT INTO zonas_envio (id, negocio_id, nombre, pago_cadete, adicional_cliente) VALUES
  (1, 1, 'Cercana', 1000.00, 0.00),
  (2, 1, 'Lejana', 2000.00, 800.00);

INSERT INTO cadetes (id, negocio_id, nombre, activo) VALUES
  (1, 1, 'Juan Pérez', 1);
