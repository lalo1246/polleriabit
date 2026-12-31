# polleriabit

SaaS multi-negocio para gestión de pollerías.

## Stack

- MySQL 8.0 (`utf8mb4`, zona horaria `America/Argentina/Buenos_Aires`, UTC-03:00)
- Backend: Node 24 + Express + `mysql2/promise`
- Frontend: React + Vite + Tailwind CSS
- Entorno: Docker Compose con hot reload por polling (Ubuntu y Windows con Docker Desktop)
- `node_modules` en volúmenes anonimizados dentro de los contenedores; credenciales y puertos solo en `.env` (no versionado)

## Modelo de datos y reglas de negocio

- Todas las tablas salvo `negocios` llevan `negocio_id`; toda consulta filtra por `negocio_id`.
- Las referencias entre tablas de un comercio usan claves foráneas compuestas `(negocio_id, id)` para impedir que un negocio acceda a datos de otro.
- Los kilos se almacenan en `DECIMAL(10,3)` y los importes en `DECIMAL(10,2)`.
- Siempre se cobra el peso real pesado, nunca el peso pedido.
- Se vende por kilo, por unidad (ej. huevos) y en promos.
- `promo_items` define los productos y cantidades de cada promo; `promo.precio` es fijo. Al vender una promo, `venta_item_componentes` guarda la copia histórica de descripción, cantidad configurada multiplicada por la cantidad de promos, unidad de venta y unidades por venta de cada componente; no hay pesaje posterior.
- En `ventas` se copian `subtotal`, `adicional_envio`, `total`, `pago_cadete` y la descripción, precio, cantidad, unidad de venta y unidades por venta de cada ítem, para que cambiar productos, promos o la lista de precios no altere el historial. Los totales se calculan siempre en el backend con los precios de la base.
- El cadete cobra `pago_cadete + adicional_cliente` (registrado en `pagos_cadete.monto`); el cliente paga solo `adicional_envio` (copia de `zonas_envio.adicional_cliente`, 0 en la zona cercana).
- No se guarda stock como saldo: se compra por `insumo` (`compras`) y se vende por `producto` o `promo`. No hay carga de despiece.
- `numero_pedido` es correlativo por negocio y lo asigna el trigger `trg_ventas_numero_pedido` con `contadores_pedidos` (atómico ante ventas simultáneas, sin duplicados ni huecos). Las ventas no se editan ni se borran: se cobran (`sin_definir` → `efectivo`/`transferencia`) o se anulan con auditoría; las anuladas no suman en los totales del día (zona `America/Argentina/Buenos_Aires`, -03:00).
- Los clientes se buscan por nombre, alias o teléfono y el teléfono no se repite dentro de un mismo negocio. Dueño y empleado cargan ventas y clientes; el superadmin solo consulta ventas y clientes.
- Las cuentas las crea el administrador del sistema; no hay registro público. Roles: `superadmin`, `dueno`, `empleado`. Solo `superadmin` tiene `negocio_id NULL`.
- `negocios.estado` es `activo` o `suspendido`.
- Excepción de acceso (solo `superadmin`): puede consultar los datos de cualquier negocio indicando el `negocio_id` en la ruta (`/api/negocios/:id/...`). La escritura sobre datos de un negocio queda limitada a productos, promos y sus ítems; nunca modifica ventas, compras, clientes, delivery ni otros datos operativos. También administra el catálogo global `catalogo_productos` y las cuentas/negocios. Para `dueno` y `empleado`, `negocio_id` sale siempre de la sesión. Toda sección nueva que se agregue (clientes, delivery, etc.) debe quedar visible también en esta vista de superadmin.
- Proveedores y compras pertenecen al negocio y no se borran: las compras se anulan con auditoría. Las compras convierten cajas/maples a la unidad base del insumo (`cantidad_envases × contenido_por_envase`), guardan el costo total, el costo por kg/unidad y el `insumo_id` de cada producto/componente en las ventas para el resumen del día (zona `America/Argentina/Buenos_Aires`). El resumen muestra comprado, vendido, pendiente y ganancia estimada sin anuladas; compras, proveedores y resumen son solo para dueño (empleado sin acceso) y superadmin solo consulta.
- `catalogo_productos` es global (sin `negocio_id` ni precio) y define nombre, unidad de venta, unidades que descuenta e insumo sugerido. Al agregar productos del catálogo a un negocio se crea o reutiliza el insumo del negocio por nombre sin duplicarlo, y se omiten/reportan productos ya existentes o con el mismo nombre. Un producto sin precio queda inactivo; productos y promos no se borran, se desactivan, y guardan quién los creó y modificó.
- Las promos tienen precio fijo y al menos dos productos distintos del negocio con cantidad; los productos por `unidad` solo admiten cantidades enteras.

## Migraciones y operación

- Todo cambio de esquema va en un archivo numerado nuevo en `database/migrations/` y se aplica con `npm run migrate` (también lo ejecuta el backend al arrancar y los tests sobre `polleriabit_test`). No se editan migraciones ya registradas en `schema_migrations`.
- Nunca borrar ni recrear la base de desarrollo (`polleriabit`), ni usar `docker compose down -v`, sin pedir confirmación explícita antes.
- `database/init.sql` solo crea bases y permisos; los datos de ejemplo viven en `database/seed.sql` y se cargan explícitamente con `npm run seed` (solo dev). Los tests usan exclusivamente `polleriabit_test`.
- MySQL 8 con binlog activo requiere `log_bin_trust_function_creators=1` para crear triggers con el usuario de la app sin `SUPER` (error 1419); configurarlo también en producción. El backend en ejecución nunca se conecta como `root`; los tests usan `root` solo para crear/recrear `polleriabit_test` y luego corren migraciones con el usuario de la app.
