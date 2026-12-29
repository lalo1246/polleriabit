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
- `promo_items` define los productos y cantidades de cada promo; `promo.precio` es fijo y no se recalcula aunque varíe el peso real. `venta_item_componentes` registra el peso real pesado de cada componente de una promo vendida.
- En `ventas` se copian `subtotal`, `adicional_envio`, `total`, `pago_cadete` y la descripción/precio de cada ítem, para que cambiar la lista de precios no altere el historial.
- El cadete cobra `pago_cadete + adicional_cliente` (registrado en `pagos_cadete.monto`); el cliente paga solo `adicional_envio` (copia de `zonas_envio.adicional_cliente`, 0 en la zona cercana).
- No se guarda stock como saldo: se compra por `insumo` (`compras`) y se vende por `producto` o `promo`. No hay carga de despiece.
- `numero_pedido` es correlativo por negocio y lo asigna el trigger `trg_ventas_numero_pedido` con `contadores_pedidos` (atómico ante ventas simultáneas, sin duplicados ni huecos).
- Las cuentas las crea el administrador del sistema; no hay registro público. Roles: `superadmin`, `dueno`, `empleado`. Solo `superadmin` tiene `negocio_id NULL`.
- `negocios.estado` es `activo` o `suspendido`.
