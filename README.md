# polleriabit

SaaS multi-negocio para gestión de pollerías: ventas por kilo, unidad y promos, clientes, zonas de envío y cadetes. Cada comercio tiene su propio `negocio_id` y las cuentas son `superadmin`, `dueno` o `empleado` (sin registro público; el superadmin se crea por consola, administra negocios y consulta los datos de cualquier comercio en modo lectura).

## Stack

- MySQL 8.0 (`utf8mb4`, `America/Argentina/Buenos_Aires`, UTC-03:00)
- Backend: Node 24 + Express + `mysql2/promise`
- Frontend: React + Vite + Tailwind CSS
- Docker Compose con hot reload por polling

## Levantar el proyecto

1. Copiar `.env.example` a `.env` y completar los valores (credenciales, puertos y `JWT_SECRET`; `.env` no se versiona).
2. `docker compose up -d`
3. Abrir el frontend en el puerto `FRONTEND_PORT` (proxy `/api` hacia el backend). El health check está en `/api/health`.

`database/init.sql` solo crea bases y permisos en el arranque inicial del volumen. Para cargar datos de ejemplo en desarrollo: `docker compose exec -T backend npm run seed` (nunca en producción ni sobre `polleriabit_test`).

## Crear el superadmin

```bash
docker compose exec backend npm run create-superadmin
```

Pide email y contraseña por terminal; crea un único usuario `superadmin` con `negocio_id NULL`.

## Tests

```bash
docker compose exec -T backend npm test
```

Usan exclusivamente la base `polleriabit_test`: el setup la recrea con `root` y luego ejecuta las migraciones con el usuario de la app. No modifican la base de desarrollo.

## Migraciones

Los cambios de esquema van en archivos numerados en `database/migrations/`. La tabla `schema_migrations` registra los aplicados y `runMigrations()` (`backend/src/migrations.js`) los ejecuta con `GET_LOCK`, sin rollback de DDL. Se invoca al arrancar el backend (`backend/src/server.js`), con `docker compose exec -T backend npm run migrate` y en los tests.

Al registrar `001_schema_inicial.sql` sobre una base ya existente, se compara el esquema antes de ejecutar y se aborta si hay diferencias. MySQL con binlog activo necesita `log_bin_trust_function_creators=1` para crear triggers con el usuario de la app (ya configurado en `docker-compose.yml`). No editar migraciones ya aplicadas; nunca borrar ni recrear `polleriabit`, ni usar `docker compose down -v`, sin confirmación explícita (ver `AGENTS.md`).
