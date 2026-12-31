import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { pool } from './db.js';

export const MIGRATIONS_DIR = process.env.MIGRATIONS_DIR || '/database/migrations';

const EXPECTED_SCHEMA = {
  tables: {
    negocios: {
      columns: {
        id: { type: 'bigint unsigned', nullable: 'NO', default: null, extra: 'auto_increment' },
        nombre: { type: 'varchar(120)', nullable: 'NO', default: null, extra: '' },
        estado: { type: "enum('activo','suspendido')", nullable: 'NO', default: 'activo', extra: '' },
        created_at: { type: 'timestamp', nullable: 'NO', default: 'CURRENT_TIMESTAMP', extra: 'DEFAULT_GENERATED' },
        updated_at: { type: 'timestamp', nullable: 'NO', default: 'CURRENT_TIMESTAMP', extra: 'DEFAULT_GENERATED on update CURRENT_TIMESTAMP' },
      },
      indexes: { PRIMARY: ['id'] },
      foreignKeys: {},
    },
    usuarios: {
      columns: {
        id: { type: 'bigint unsigned', nullable: 'NO', default: null, extra: 'auto_increment' },
        negocio_id: { type: 'bigint unsigned', nullable: 'YES', default: null, extra: '' },
        nombre: { type: 'varchar(120)', nullable: 'NO', default: null, extra: '' },
        email: { type: 'varchar(190)', nullable: 'NO', default: null, extra: '' },
        password_hash: { type: 'varchar(255)', nullable: 'NO', default: null, extra: '' },
        rol: { type: "enum('superadmin','dueno','empleado')", nullable: 'NO', default: null, extra: '' },
        activo: { type: 'tinyint(1)', nullable: 'NO', default: '1', extra: '' },
        debe_cambiar_password: { type: 'tinyint(1)', nullable: 'NO', default: '0', extra: '' },
        sesion_version: { type: 'int unsigned', nullable: 'NO', default: '0', extra: '' },
        telegram_user_id: { type: 'bigint unsigned', nullable: 'YES', default: null, extra: '' },
        created_at: { type: 'timestamp', nullable: 'NO', default: 'CURRENT_TIMESTAMP', extra: 'DEFAULT_GENERATED' },
        updated_at: { type: 'timestamp', nullable: 'NO', default: 'CURRENT_TIMESTAMP', extra: 'DEFAULT_GENERATED on update CURRENT_TIMESTAMP' },
      },
      indexes: {
        PRIMARY: ['id'],
        uq_usuarios_scope: ['negocio_id', 'id'],
        uq_usuarios_email: ['email'],
        uq_usuarios_telegram: ['telegram_user_id'],
      },
      foreignKeys: {
        fk_usuarios_negocio: { columns: ['negocio_id'], refTable: 'negocios', refColumns: ['id'] },
      },
    },
    clientes: {
      columns: {
        id: { type: 'bigint unsigned', nullable: 'NO', default: null, extra: 'auto_increment' },
        negocio_id: { type: 'bigint unsigned', nullable: 'NO', default: null, extra: '' },
        nombre: { type: 'varchar(150)', nullable: 'NO', default: null, extra: '' },
        alias: { type: 'varchar(80)', nullable: 'YES', default: null, extra: '' },
        telefono: { type: 'varchar(40)', nullable: 'YES', default: null, extra: '' },
        direccion: { type: 'varchar(255)', nullable: 'YES', default: null, extra: '' },
        created_at: { type: 'timestamp', nullable: 'NO', default: 'CURRENT_TIMESTAMP', extra: 'DEFAULT_GENERATED' },
        updated_at: { type: 'timestamp', nullable: 'NO', default: 'CURRENT_TIMESTAMP', extra: 'DEFAULT_GENERATED on update CURRENT_TIMESTAMP' },
      },
      indexes: { PRIMARY: ['id'], uq_clientes_scope: ['negocio_id', 'id'], uq_clientes_telefono: ['negocio_id', 'telefono'] },
      foreignKeys: { fk_clientes_negocio: { columns: ['negocio_id'], refTable: 'negocios', refColumns: ['id'] } },
    },
    insumos: {
      columns: {
        id: { type: 'bigint unsigned', nullable: 'NO', default: null, extra: 'auto_increment' },
        negocio_id: { type: 'bigint unsigned', nullable: 'NO', default: null, extra: '' },
        nombre: { type: 'varchar(120)', nullable: 'NO', default: null, extra: '' },
        unidad: { type: "enum('kg','unidad','caja','maple')", nullable: 'NO', default: null, extra: '' },
        created_at: { type: 'timestamp', nullable: 'NO', default: 'CURRENT_TIMESTAMP', extra: 'DEFAULT_GENERATED' },
        updated_at: { type: 'timestamp', nullable: 'NO', default: 'CURRENT_TIMESTAMP', extra: 'DEFAULT_GENERATED on update CURRENT_TIMESTAMP' },
      },
      indexes: { PRIMARY: ['id'], uq_insumos_scope: ['negocio_id', 'id'], uq_insumos_nombre: ['negocio_id', 'nombre'] },
      foreignKeys: { fk_insumos_negocio: { columns: ['negocio_id'], refTable: 'negocios', refColumns: ['id'] } },
    },
    catalogo_productos: {
      columns: {
        id: { type: 'bigint unsigned', nullable: 'NO', default: null, extra: 'auto_increment' },
        nombre: { type: 'varchar(150)', nullable: 'NO', default: null, extra: '' },
        unidad_venta: { type: "enum('kg','unidad')", nullable: 'NO', default: null, extra: '' },
        unidades_que_descuenta: { type: 'decimal(10,3)', nullable: 'NO', default: '1.000', extra: '' },
        insumo_sugerido: { type: 'varchar(120)', nullable: 'NO', default: null, extra: '' },
        created_at: { type: 'timestamp', nullable: 'NO', default: 'CURRENT_TIMESTAMP', extra: 'DEFAULT_GENERATED' },
        updated_at: { type: 'timestamp', nullable: 'NO', default: 'CURRENT_TIMESTAMP', extra: 'DEFAULT_GENERATED on update CURRENT_TIMESTAMP' },
      },
      indexes: { PRIMARY: ['id'], uq_catalogo_productos_nombre: ['nombre'] },
      foreignKeys: {},
    },
    productos: {
      columns: {
        id: { type: 'bigint unsigned', nullable: 'NO', default: null, extra: 'auto_increment' },
        negocio_id: { type: 'bigint unsigned', nullable: 'NO', default: null, extra: '' },
        nombre: { type: 'varchar(150)', nullable: 'NO', default: null, extra: '' },
        unidad_venta: { type: "enum('kg','unidad')", nullable: 'NO', default: null, extra: '' },
        precio: { type: 'decimal(10,2)', nullable: 'YES', default: null, extra: '' },
        insumo_id: { type: 'bigint unsigned', nullable: 'YES', default: null, extra: '' },
        catalogo_producto_id: { type: 'bigint unsigned', nullable: 'YES', default: null, extra: '' },
        unidades_por_venta: { type: 'decimal(10,3)', nullable: 'NO', default: '1.000', extra: '' },
        activo: { type: 'tinyint(1)', nullable: 'NO', default: '1', extra: '' },
        creado_por_usuario_id: { type: 'bigint unsigned', nullable: 'YES', default: null, extra: '' },
        modificado_por_usuario_id: { type: 'bigint unsigned', nullable: 'YES', default: null, extra: '' },
        created_at: { type: 'timestamp', nullable: 'NO', default: 'CURRENT_TIMESTAMP', extra: 'DEFAULT_GENERATED' },
        updated_at: { type: 'timestamp', nullable: 'NO', default: 'CURRENT_TIMESTAMP', extra: 'DEFAULT_GENERATED on update CURRENT_TIMESTAMP' },
      },
      indexes: {
        PRIMARY: ['id'],
        uq_productos_scope: ['negocio_id', 'id'],
        uq_productos_nombre: ['negocio_id', 'nombre'],
        uq_productos_catalogo: ['negocio_id', 'catalogo_producto_id'],
        idx_productos_catalogo: ['catalogo_producto_id'],
        idx_productos_creado_por: ['creado_por_usuario_id'],
        idx_productos_modificado_por: ['modificado_por_usuario_id'],
        fk_productos_insumo: ['negocio_id', 'insumo_id'],
      },
      foreignKeys: {
        fk_productos_negocio: { columns: ['negocio_id'], refTable: 'negocios', refColumns: ['id'] },
        fk_productos_insumo: { columns: ['negocio_id', 'insumo_id'], refTable: 'insumos', refColumns: ['negocio_id', 'id'] },
        fk_productos_catalogo: { columns: ['catalogo_producto_id'], refTable: 'catalogo_productos', refColumns: ['id'] },
        fk_productos_creado_por: { columns: ['creado_por_usuario_id'], refTable: 'usuarios', refColumns: ['id'] },
        fk_productos_modificado_por: { columns: ['modificado_por_usuario_id'], refTable: 'usuarios', refColumns: ['id'] },
      },
    },
    promos: {
      columns: {
        id: { type: 'bigint unsigned', nullable: 'NO', default: null, extra: 'auto_increment' },
        negocio_id: { type: 'bigint unsigned', nullable: 'NO', default: null, extra: '' },
        nombre: { type: 'varchar(150)', nullable: 'NO', default: null, extra: '' },
        precio: { type: 'decimal(10,2)', nullable: 'NO', default: null, extra: '' },
        activo: { type: 'tinyint(1)', nullable: 'NO', default: '1', extra: '' },
        creado_por_usuario_id: { type: 'bigint unsigned', nullable: 'YES', default: null, extra: '' },
        modificado_por_usuario_id: { type: 'bigint unsigned', nullable: 'YES', default: null, extra: '' },
        created_at: { type: 'timestamp', nullable: 'NO', default: 'CURRENT_TIMESTAMP', extra: 'DEFAULT_GENERATED' },
        updated_at: { type: 'timestamp', nullable: 'NO', default: 'CURRENT_TIMESTAMP', extra: 'DEFAULT_GENERATED on update CURRENT_TIMESTAMP' },
      },
      indexes: {
        PRIMARY: ['id'],
        uq_promos_scope: ['negocio_id', 'id'],
        uq_promos_nombre: ['negocio_id', 'nombre'],
        idx_promos_creado_por: ['creado_por_usuario_id'],
        idx_promos_modificado_por: ['modificado_por_usuario_id'],
      },
      foreignKeys: {
        fk_promos_negocio: { columns: ['negocio_id'], refTable: 'negocios', refColumns: ['id'] },
        fk_promos_creado_por: { columns: ['creado_por_usuario_id'], refTable: 'usuarios', refColumns: ['id'] },
        fk_promos_modificado_por: { columns: ['modificado_por_usuario_id'], refTable: 'usuarios', refColumns: ['id'] },
      },
    },
    promo_items: {
      columns: {
        id: { type: 'bigint unsigned', nullable: 'NO', default: null, extra: 'auto_increment' },
        negocio_id: { type: 'bigint unsigned', nullable: 'NO', default: null, extra: '' },
        promo_id: { type: 'bigint unsigned', nullable: 'NO', default: null, extra: '' },
        producto_id: { type: 'bigint unsigned', nullable: 'NO', default: null, extra: '' },
        cantidad: { type: 'decimal(10,3)', nullable: 'NO', default: null, extra: '' },
      },
      indexes: { PRIMARY: ['id'], uq_promo_items_scope: ['negocio_id', 'id'], uq_promo_items_promo_producto: ['negocio_id', 'promo_id', 'producto_id'], fk_promo_items_producto: ['negocio_id', 'producto_id'] },
      foreignKeys: {
        fk_promo_items_negocio: { columns: ['negocio_id'], refTable: 'negocios', refColumns: ['id'] },
        fk_promo_items_promo: { columns: ['negocio_id', 'promo_id'], refTable: 'promos', refColumns: ['negocio_id', 'id'] },
        fk_promo_items_producto: { columns: ['negocio_id', 'producto_id'], refTable: 'productos', refColumns: ['negocio_id', 'id'] },
      },
    },
    proveedores: {
      columns: {
        id: { type: 'bigint unsigned', nullable: 'NO', default: null, extra: 'auto_increment' },
        negocio_id: { type: 'bigint unsigned', nullable: 'NO', default: null, extra: '' },
        nombre: { type: 'varchar(120)', nullable: 'NO', default: null, extra: '' },
        telefono: { type: 'varchar(40)', nullable: 'YES', default: null, extra: '' },
        observaciones: { type: 'text', nullable: 'YES', default: null, extra: '' },
        created_at: { type: 'timestamp', nullable: 'NO', default: 'CURRENT_TIMESTAMP', extra: 'DEFAULT_GENERATED' },
        updated_at: { type: 'timestamp', nullable: 'NO', default: 'CURRENT_TIMESTAMP', extra: 'DEFAULT_GENERATED on update CURRENT_TIMESTAMP' },
      },
      indexes: { PRIMARY: ['id'], uq_proveedores_scope: ['negocio_id', 'id'], idx_proveedores_nombre: ['negocio_id', 'nombre'] },
      foreignKeys: {
        fk_proveedores_negocio: { columns: ['negocio_id'], refTable: 'negocios', refColumns: ['id'] },
      },
    },
    compras: {
      columns: {
        id: { type: 'bigint unsigned', nullable: 'NO', default: null, extra: 'auto_increment' },
        negocio_id: { type: 'bigint unsigned', nullable: 'NO', default: null, extra: '' },
        proveedor_id: { type: 'bigint unsigned', nullable: 'YES', default: null, extra: '' },
        fecha: { type: 'datetime', nullable: 'NO', default: null, extra: '' },
        insumo_id: { type: 'bigint unsigned', nullable: 'NO', default: null, extra: '' },
        presentacion: { type: "enum('kg','unidad','caja','maple')", nullable: 'NO', default: null, extra: '' },
        cantidad_envases: { type: 'decimal(10,3)', nullable: 'NO', default: null, extra: '' },
        contenido_por_envase: { type: 'decimal(10,3)', nullable: 'NO', default: null, extra: '' },
        cantidad: { type: 'decimal(10,3)', nullable: 'NO', default: null, extra: '' },
        unidad_base: { type: "enum('kg','unidad')", nullable: 'NO', default: null, extra: '' },
        costo_total: { type: 'decimal(10,2)', nullable: 'NO', default: null, extra: '' },
        costo_unitario_base: { type: 'decimal(10,4)', nullable: 'NO', default: null, extra: '' },
        estado: { type: "enum('confirmada','anulada')", nullable: 'NO', default: 'confirmada', extra: '' },
        anulada_at: { type: 'datetime', nullable: 'YES', default: null, extra: '' },
        anulada_por_usuario_id: { type: 'bigint unsigned', nullable: 'YES', default: null, extra: '' },
        created_at: { type: 'timestamp', nullable: 'NO', default: 'CURRENT_TIMESTAMP', extra: 'DEFAULT_GENERATED' },
      },
      indexes: {
        PRIMARY: ['id'],
        uq_compras_scope: ['negocio_id', 'id'],
        idx_compras_fecha: ['negocio_id', 'fecha'],
        fk_compras_insumo: ['negocio_id', 'insumo_id'],
        idx_compras_proveedor: ['negocio_id', 'proveedor_id'],
        idx_compras_anulada_por: ['anulada_por_usuario_id'],
      },
      foreignKeys: {
        fk_compras_negocio: { columns: ['negocio_id'], refTable: 'negocios', refColumns: ['id'] },
        fk_compras_insumo: { columns: ['negocio_id', 'insumo_id'], refTable: 'insumos', refColumns: ['negocio_id', 'id'] },
        fk_compras_proveedor: { columns: ['negocio_id', 'proveedor_id'], refTable: 'proveedores', refColumns: ['negocio_id', 'id'] },
        fk_compras_anulada_por: { columns: ['anulada_por_usuario_id'], refTable: 'usuarios', refColumns: ['id'] },
      },
    },
    zonas_envio: {
      columns: {
        id: { type: 'bigint unsigned', nullable: 'NO', default: null, extra: 'auto_increment' },
        negocio_id: { type: 'bigint unsigned', nullable: 'NO', default: null, extra: '' },
        nombre: { type: 'varchar(120)', nullable: 'NO', default: null, extra: '' },
        pago_cadete: { type: 'decimal(10,2)', nullable: 'NO', default: '0.00', extra: '' },
        adicional_cliente: { type: 'decimal(10,2)', nullable: 'NO', default: '0.00', extra: '' },
        created_at: { type: 'timestamp', nullable: 'NO', default: 'CURRENT_TIMESTAMP', extra: 'DEFAULT_GENERATED' },
        updated_at: { type: 'timestamp', nullable: 'NO', default: 'CURRENT_TIMESTAMP', extra: 'DEFAULT_GENERATED on update CURRENT_TIMESTAMP' },
      },
      indexes: { PRIMARY: ['id'], uq_zonas_envio_scope: ['negocio_id', 'id'], uq_zonas_envio_nombre: ['negocio_id', 'nombre'] },
      foreignKeys: { fk_zonas_envio_negocio: { columns: ['negocio_id'], refTable: 'negocios', refColumns: ['id'] } },
    },
    cadetes: {
      columns: {
        id: { type: 'bigint unsigned', nullable: 'NO', default: null, extra: 'auto_increment' },
        negocio_id: { type: 'bigint unsigned', nullable: 'NO', default: null, extra: '' },
        nombre: { type: 'varchar(120)', nullable: 'NO', default: null, extra: '' },
        activo: { type: 'tinyint(1)', nullable: 'NO', default: '1', extra: '' },
        created_at: { type: 'timestamp', nullable: 'NO', default: 'CURRENT_TIMESTAMP', extra: 'DEFAULT_GENERATED' },
        updated_at: { type: 'timestamp', nullable: 'NO', default: 'CURRENT_TIMESTAMP', extra: 'DEFAULT_GENERATED on update CURRENT_TIMESTAMP' },
      },
      indexes: { PRIMARY: ['id'], uq_cadetes_scope: ['negocio_id', 'id'], uq_cadetes_nombre: ['negocio_id', 'nombre'] },
      foreignKeys: { fk_cadetes_negocio: { columns: ['negocio_id'], refTable: 'negocios', refColumns: ['id'] } },
    },
    contadores_pedidos: {
      columns: {
        negocio_id: { type: 'bigint unsigned', nullable: 'NO', default: null, extra: '' },
        ultimo_numero: { type: 'int unsigned', nullable: 'NO', default: null, extra: '' },
      },
      indexes: { PRIMARY: ['negocio_id'] },
      foreignKeys: { fk_contadores_negocio: { columns: ['negocio_id'], refTable: 'negocios', refColumns: ['id'] } },
    },
    ventas: {
      columns: {
        id: { type: 'bigint unsigned', nullable: 'NO', default: null, extra: 'auto_increment' },
        negocio_id: { type: 'bigint unsigned', nullable: 'NO', default: null, extra: '' },
        numero_pedido: { type: 'int unsigned', nullable: 'NO', default: null, extra: '' },
        cliente_id: { type: 'bigint unsigned', nullable: 'YES', default: null, extra: '' },
        usuario_id: { type: 'bigint unsigned', nullable: 'YES', default: null, extra: '' },
        origen: { type: "enum('telegram','web')", nullable: 'NO', default: null, extra: '' },
        estado: { type: "enum('confirmada','anulada')", nullable: 'NO', default: 'confirmada', extra: '' },
        medio_pago: { type: "enum('efectivo','transferencia','sin_definir')", nullable: 'NO', default: 'sin_definir', extra: '' },
        subtotal: { type: 'decimal(10,2)', nullable: 'NO', default: '0.00', extra: '' },
        adicional_envio: { type: 'decimal(10,2)', nullable: 'NO', default: '0.00', extra: '' },
        total: { type: 'decimal(10,2)', nullable: 'NO', default: '0.00', extra: '' },
        zona_id: { type: 'bigint unsigned', nullable: 'YES', default: null, extra: '' },
        cadete_id: { type: 'bigint unsigned', nullable: 'YES', default: null, extra: '' },
        pago_cadete: { type: 'decimal(10,2)', nullable: 'NO', default: '0.00', extra: '' },
        texto_transcripto: { type: 'text', nullable: 'YES', default: null, extra: '' },
        telegram_update_id: { type: 'bigint unsigned', nullable: 'YES', default: null, extra: '' },
        created_at: { type: 'timestamp', nullable: 'NO', default: 'CURRENT_TIMESTAMP', extra: 'DEFAULT_GENERATED' },
        updated_at: { type: 'timestamp', nullable: 'NO', default: 'CURRENT_TIMESTAMP', extra: 'DEFAULT_GENERATED on update CURRENT_TIMESTAMP' },
        anulada_at: { type: 'datetime', nullable: 'YES', default: null, extra: '' },
        anulada_por_usuario_id: { type: 'bigint unsigned', nullable: 'YES', default: null, extra: '' },
      },
      indexes: {
        PRIMARY: ['id'], uq_ventas_scope: ['negocio_id', 'id'], uq_ventas_pedido: ['negocio_id', 'numero_pedido'],
        uq_ventas_telegram_update: ['telegram_update_id'], idx_ventas_fecha: ['negocio_id', 'created_at'],
        fk_ventas_cliente: ['negocio_id', 'cliente_id'], fk_ventas_usuario: ['negocio_id', 'usuario_id'],
        fk_ventas_zona: ['negocio_id', 'zona_id'], fk_ventas_cadete: ['negocio_id', 'cadete_id'],
        idx_ventas_anulada_por: ['anulada_por_usuario_id'],
      },
      foreignKeys: {
        fk_ventas_negocio: { columns: ['negocio_id'], refTable: 'negocios', refColumns: ['id'] },
        fk_ventas_cliente: { columns: ['negocio_id', 'cliente_id'], refTable: 'clientes', refColumns: ['negocio_id', 'id'] },
        fk_ventas_usuario: { columns: ['negocio_id', 'usuario_id'], refTable: 'usuarios', refColumns: ['negocio_id', 'id'] },
        fk_ventas_zona: { columns: ['negocio_id', 'zona_id'], refTable: 'zonas_envio', refColumns: ['negocio_id', 'id'] },
        fk_ventas_cadete: { columns: ['negocio_id', 'cadete_id'], refTable: 'cadetes', refColumns: ['negocio_id', 'id'] },
        fk_ventas_anulada_por: { columns: ['anulada_por_usuario_id'], refTable: 'usuarios', refColumns: ['id'] },
      },
    },
    venta_items: {
      columns: {
        id: { type: 'bigint unsigned', nullable: 'NO', default: null, extra: 'auto_increment' },
        negocio_id: { type: 'bigint unsigned', nullable: 'NO', default: null, extra: '' },
        venta_id: { type: 'bigint unsigned', nullable: 'NO', default: null, extra: '' },
        tipo: { type: "enum('producto','promo')", nullable: 'NO', default: null, extra: '' },
        producto_id: { type: 'bigint unsigned', nullable: 'YES', default: null, extra: '' },
        promo_id: { type: 'bigint unsigned', nullable: 'YES', default: null, extra: '' },
        insumo_id: { type: 'bigint unsigned', nullable: 'YES', default: null, extra: '' },
        descripcion: { type: 'varchar(200)', nullable: 'NO', default: null, extra: '' },
        cantidad: { type: 'decimal(10,3)', nullable: 'NO', default: null, extra: '' },
        unidad_venta: { type: "enum('kg','unidad')", nullable: 'YES', default: null, extra: '' },
        unidades_por_venta: { type: 'decimal(10,3)', nullable: 'YES', default: null, extra: '' },
        precio_unitario: { type: 'decimal(10,2)', nullable: 'NO', default: null, extra: '' },
        importe: { type: 'decimal(10,2)', nullable: 'NO', default: null, extra: '' },
      },
      indexes: {
        PRIMARY: ['id'],
        uq_venta_items_scope: ['negocio_id', 'id'],
        idx_venta_items_venta: ['negocio_id', 'venta_id'],
        idx_venta_items_insumo: ['negocio_id', 'insumo_id'],
        fk_venta_items_producto: ['negocio_id', 'producto_id'],
        fk_venta_items_promo: ['negocio_id', 'promo_id'],
      },
      foreignKeys: {
        fk_venta_items_negocio: { columns: ['negocio_id'], refTable: 'negocios', refColumns: ['id'] },
        fk_venta_items_venta: { columns: ['negocio_id', 'venta_id'], refTable: 'ventas', refColumns: ['negocio_id', 'id'] },
        fk_venta_items_insumo: { columns: ['negocio_id', 'insumo_id'], refTable: 'insumos', refColumns: ['negocio_id', 'id'] },
        fk_venta_items_producto: { columns: ['negocio_id', 'producto_id'], refTable: 'productos', refColumns: ['negocio_id', 'id'] },
        fk_venta_items_promo: { columns: ['negocio_id', 'promo_id'], refTable: 'promos', refColumns: ['negocio_id', 'id'] },
      },
    },
    venta_item_componentes: {
      columns: {
        id: { type: 'bigint unsigned', nullable: 'NO', default: null, extra: 'auto_increment' },
        negocio_id: { type: 'bigint unsigned', nullable: 'NO', default: null, extra: '' },
        venta_item_id: { type: 'bigint unsigned', nullable: 'NO', default: null, extra: '' },
        producto_id: { type: 'bigint unsigned', nullable: 'NO', default: null, extra: '' },
        insumo_id: { type: 'bigint unsigned', nullable: 'YES', default: null, extra: '' },
        descripcion: { type: 'varchar(200)', nullable: 'NO', default: null, extra: '' },
        cantidad: { type: 'decimal(10,3)', nullable: 'NO', default: null, extra: '' },
        unidad_venta: { type: "enum('kg','unidad')", nullable: 'NO', default: null, extra: '' },
        unidades_por_venta: { type: 'decimal(10,3)', nullable: 'NO', default: null, extra: '' },
      },
      indexes: {
        PRIMARY: ['id'],
        uq_componentes_scope: ['negocio_id', 'id'],
        idx_componentes_item: ['negocio_id', 'venta_item_id'],
        idx_componentes_insumo: ['negocio_id', 'insumo_id'],
        fk_componentes_producto: ['negocio_id', 'producto_id'],
      },
      foreignKeys: {
        fk_componentes_negocio: { columns: ['negocio_id'], refTable: 'negocios', refColumns: ['id'] },
        fk_componentes_item: { columns: ['negocio_id', 'venta_item_id'], refTable: 'venta_items', refColumns: ['negocio_id', 'id'] },
        fk_componentes_insumo: { columns: ['negocio_id', 'insumo_id'], refTable: 'insumos', refColumns: ['negocio_id', 'id'] },
        fk_componentes_producto: { columns: ['negocio_id', 'producto_id'], refTable: 'productos', refColumns: ['negocio_id', 'id'] },
      },
    },
    pagos_cadete: {
      columns: {
        id: { type: 'bigint unsigned', nullable: 'NO', default: null, extra: 'auto_increment' },
        negocio_id: { type: 'bigint unsigned', nullable: 'NO', default: null, extra: '' },
        fecha: { type: 'datetime', nullable: 'NO', default: null, extra: '' },
        cadete_id: { type: 'bigint unsigned', nullable: 'NO', default: null, extra: '' },
        monto: { type: 'decimal(10,2)', nullable: 'NO', default: null, extra: '' },
        created_at: { type: 'timestamp', nullable: 'NO', default: 'CURRENT_TIMESTAMP', extra: 'DEFAULT_GENERATED' },
      },
      indexes: { PRIMARY: ['id'], uq_pagos_cadete_scope: ['negocio_id', 'id'], idx_pagos_cadete_fecha: ['negocio_id', 'fecha'], fk_pagos_cadete_cadete: ['negocio_id', 'cadete_id'] },
      foreignKeys: {
        fk_pagos_cadete_negocio: { columns: ['negocio_id'], refTable: 'negocios', refColumns: ['id'] },
        fk_pagos_cadete_cadete: { columns: ['negocio_id', 'cadete_id'], refTable: 'cadetes', refColumns: ['negocio_id', 'id'] },
      },
    },
  },
  triggers: {
    trg_ventas_numero_pedido: {
      event: 'INSERT',
      timing: 'BEFORE',
      table: 'ventas',
      statementIncludes: ['contadores_pedidos', 'LAST_INSERT_ID', 'NEW.numero_pedido'],
    },
  },
};

function normDefault(value) {
  if (value === null || value === undefined) return null;
  return String(value);
}

function normExtra(value) {
  return String(value || '').toLowerCase().replace(/\s+/g, ' ').trim();
}

function normType(value) {
  return String(value || '').toLowerCase().replace(/\s+/g, '');
}

export function parseSqlStatements(sql) {
  const statements = [];
  let delimiter = ';';
  let current = '';
  let beginDepth = 0;

  const flush = (stmt) => {
    const trimmed = stmt.trim();
    if (trimmed) statements.push(trimmed);
    current = '';
    beginDepth = 0;
  };

  const lines = sql.replace(/\r\n/g, '\n').split('\n');
  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i];
    const trimmed = line.trim();

    if (!current && /^DELIMITER\s+/i.test(trimmed)) {
      delimiter = trimmed.split(/\s+/)[1];
      continue;
    }
    if (!current && (trimmed === '' || trimmed.startsWith('--'))) continue;

    current += (current ? '\n' : '') + line;

    if (delimiter === ';') {
      const upper = line
        .replace(/'[^']*'/g, "''")
        .replace(/"[^"]*"/g, '""')
        .replace(/`[^`]*`/g, '``')
        .replace(/--.*$/, '')
        .toUpperCase();
      const begins = (upper.match(/\bBEGIN\b/g) || []).length;
      const ends = (upper.match(/\bEND\b/g) || []).length;
      beginDepth += begins - ends;
      if (beginDepth < 0) beginDepth = 0;

      const check = current.trimEnd();
      if (beginDepth === 0 && check.endsWith(';')) {
        flush(check.slice(0, -1));
      }
    } else {
      const check = current.trimEnd();
      if (check.endsWith(delimiter)) {
        flush(check.slice(0, -delimiter.length));
        delimiter = ';';
      }
    }
  }

  const tail = current.trim();
  if (tail) flush(tail.endsWith(';') ? tail.slice(0, -1) : tail);
  return statements.filter(Boolean);
}

async function ensureMigrationsTable(conn) {
  await conn.query(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      filename VARCHAR(255) NOT NULL,
      applied_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
      PRIMARY KEY (filename)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `);
}

async function listMigrationFiles(dir) {
  let entries;
  try {
    entries = await readdir(dir);
  } catch (error) {
    if (error.code === 'ENOENT') {
      throw new Error(`No existe la carpeta de migraciones: ${dir}`);
    }
    throw error;
  }
  return entries.filter((f) => /^\d+.*\.sql$/i.test(f)).sort();
}

async function getApplied(conn) {
  const [rows] = await conn.query('SELECT filename FROM schema_migrations ORDER BY filename');
  return new Set(rows.map((r) => r.filename));
}

async function compareSchema(conn, dbName) {
  const diffs = [];
  const [tableRows] = await conn.query(
    `SELECT TABLE_NAME FROM information_schema.TABLES WHERE TABLE_SCHEMA = ? AND TABLE_TYPE = 'BASE TABLE'`,
    [dbName]
  );
  const actualTables = new Set(tableRows.map((r) => r.TABLE_NAME));

  for (const [table, expected] of Object.entries(EXPECTED_SCHEMA.tables)) {
    if (!actualTables.has(table)) {
      diffs.push(`falta tabla ${table}`);
      continue;
    }
    const [cols] = await conn.query(
      `SELECT COLUMN_NAME, COLUMN_TYPE, IS_NULLABLE, COLUMN_DEFAULT, EXTRA
       FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = ? AND TABLE_NAME = ? ORDER BY ORDINAL_POSITION`,
      [dbName, table]
    );
    const actualCols = new Map(cols.map((c) => [c.COLUMN_NAME, c]));
    for (const [name, exp] of Object.entries(expected.columns)) {
      const col = actualCols.get(name);
      if (!col) {
        diffs.push(`falta columna ${table}.${name}`);
        continue;
      }
      if (normType(col.COLUMN_TYPE) !== normType(exp.type)) diffs.push(`tipo distinto ${table}.${name}: esperado ${exp.type}, actual ${col.COLUMN_TYPE}`);
      if (col.IS_NULLABLE !== exp.nullable) diffs.push(`nullable distinto ${table}.${name}: esperado ${exp.nullable}, actual ${col.IS_NULLABLE}`);
      const actualDefault = normDefault(col.COLUMN_DEFAULT);
      const expectedDefault = normDefault(exp.default);
      if (actualDefault !== expectedDefault && !(expectedDefault === null && actualDefault === null)) {
        // MySQL can report defaults slightly differently; compare normalized.
        if (String(actualDefault).toLowerCase() !== String(expectedDefault).toLowerCase()) {
          diffs.push(`default distinto ${table}.${name}: esperado ${exp.default}, actual ${col.COLUMN_DEFAULT}`);
        }
      }
      const actualExtra = normExtra(col.EXTRA);
      const expectedExtra = normExtra(exp.extra);
      if (actualExtra !== expectedExtra) diffs.push(`extra distinto ${table}.${name}: esperado "${exp.extra}", actual "${col.EXTRA}"`);
    }
    for (const name of actualCols.keys()) {
      if (!expected.columns[name]) diffs.push(`columna extra ${table}.${name}`);
    }

    const [idxRows] = await conn.query(
      `SELECT INDEX_NAME, COLUMN_NAME, SEQ_IN_INDEX, NON_UNIQUE
       FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = ? AND TABLE_NAME = ? ORDER BY INDEX_NAME, SEQ_IN_INDEX`,
      [dbName, table]
    );
    const actualIndexes = new Map();
    for (const row of idxRows) {
      if (!actualIndexes.has(row.INDEX_NAME)) actualIndexes.set(row.INDEX_NAME, []);
      actualIndexes.get(row.INDEX_NAME).push(row.COLUMN_NAME);
    }
    for (const [idx, colsExpected] of Object.entries(expected.indexes)) {
      const actual = actualIndexes.get(idx);
      if (!actual) {
        diffs.push(`falta índice ${table}.${idx}`);
      } else if (actual.join(',') !== colsExpected.join(',')) {
        diffs.push(`índice distinto ${table}.${idx}: esperado (${colsExpected.join(',')}), actual (${actual.join(',')})`);
      }
    }

    const [fkRows] = await conn.query(
      `SELECT kcu.CONSTRAINT_NAME, kcu.COLUMN_NAME, kcu.REFERENCED_TABLE_NAME, kcu.REFERENCED_COLUMN_NAME, kcu.ORDINAL_POSITION
       FROM information_schema.KEY_COLUMN_USAGE kcu
       WHERE kcu.TABLE_SCHEMA = ? AND kcu.TABLE_NAME = ? AND kcu.REFERENCED_TABLE_NAME IS NOT NULL
       ORDER BY kcu.CONSTRAINT_NAME, kcu.ORDINAL_POSITION`,
      [dbName, table]
    );
    const actualFks = new Map();
    for (const row of fkRows) {
      if (!actualFks.has(row.CONSTRAINT_NAME)) actualFks.set(row.CONSTRAINT_NAME, { columns: [], refTable: row.REFERENCED_TABLE_NAME, refColumns: [] });
      const fk = actualFks.get(row.CONSTRAINT_NAME);
      fk.columns.push(row.COLUMN_NAME);
      fk.refColumns.push(row.REFERENCED_COLUMN_NAME);
    }
    for (const [name, exp] of Object.entries(expected.foreignKeys)) {
      const actual = actualFks.get(name);
      if (!actual) {
        diffs.push(`falta FK ${table}.${name}`);
      } else if (actual.refTable !== exp.refTable || actual.columns.join(',') !== exp.columns.join(',') || actual.refColumns.join(',') !== exp.refColumns.join(',')) {
        diffs.push(`FK distinta ${table}.${name}: esperado ${exp.columns.join(',')} -> ${exp.refTable}(${exp.refColumns.join(',')}), actual ${actual.columns.join(',')} -> ${actual.refTable}(${actual.refColumns.join(',')})`);
      }
    }
  }

  for (const table of actualTables) {
    if (!EXPECTED_SCHEMA.tables[table] && table !== 'schema_migrations') {
      diffs.push(`tabla extra ${table}`);
    }
  }

  const [triggers] = await conn.query(
    `SELECT TRIGGER_NAME, EVENT_MANIPULATION, ACTION_TIMING, EVENT_OBJECT_TABLE, ACTION_STATEMENT
     FROM information_schema.TRIGGERS WHERE TRIGGER_SCHEMA = ?`,
    [dbName]
  );
  const actualTriggers = new Map(triggers.map((t) => [t.TRIGGER_NAME, t]));
  for (const [name, exp] of Object.entries(EXPECTED_SCHEMA.triggers)) {
    const actual = actualTriggers.get(name);
    if (!actual) {
      diffs.push(`falta trigger ${name}`);
      continue;
    }
    if (actual.EVENT_MANIPULATION !== exp.event || actual.ACTION_TIMING !== exp.timing || actual.EVENT_OBJECT_TABLE !== exp.table) {
      diffs.push(`trigger distinto ${name}: esperado ${exp.timing} ${exp.event} ON ${exp.table}, actual ${actual.ACTION_TIMING} ${actual.EVENT_MANIPULATION} ON ${actual.EVENT_OBJECT_TABLE}`);
    }
    const stmt = String(actual.ACTION_STATEMENT || '').toLowerCase();
    for (const token of exp.statementIncludes) {
      if (!stmt.includes(token.toLowerCase())) {
        diffs.push(`trigger ${name} no contiene "${token}"`);
      }
    }
  }

  return diffs;
}

export async function runMigrations({
  dir = MIGRATIONS_DIR,
  database = process.env.MYSQL_DATABASE,
  connection = pool,
  logger = console,
} = {}) {
  if (!database) throw new Error('MYSQL_DATABASE es obligatorio para migraciones');
  const lockName = `polleriabit_migrations_${database}`;
  const conn = await connection.getConnection();
  try {
    const [lockRows] = await conn.query('SELECT GET_LOCK(?, 30) AS got', [lockName]);
    if (!lockRows[0] || Number(lockRows[0].got) !== 1) {
      throw new Error(`No se pudo obtener lock de migraciones (${lockName})`);
    }
    try {
      await ensureMigrationsTable(conn);
      const applied = await getApplied(conn);
      const files = await listMigrationFiles(dir);

      for (const file of files) {
        if (applied.has(file)) continue;
        const fullPath = path.join(dir, file);
        const sql = await readFile(fullPath, 'utf8');

        if (file === '001_schema_inicial.sql') {
          const [existingTables] = await conn.query(
            `SELECT COUNT(*) AS total FROM information_schema.TABLES
             WHERE TABLE_SCHEMA = ? AND TABLE_TYPE = 'BASE TABLE' AND TABLE_NAME <> 'schema_migrations'`,
            [database]
          );
          const hasExistingSchema = Number(existingTables[0].total) > 0;
          if (hasExistingSchema) {
            const diffs = await compareSchema(conn, database);
            if (diffs.length > 0) {
              const detail = diffs.map((d) => `- ${d}`).join('\n');
              throw new Error(
                `Migración fallida: ${file}\nLa base existente no coincide con el esquema esperado. No se ejecutó ni registró la migración.\nDiferencias:\n${detail}`
              );
            }
          }
          const statements = parseSqlStatements(sql);
          for (const statement of statements) {
            try {
              await conn.query(statement);
            } catch (error) {
              throw new Error(`Migración fallida: ${file}\nSentencia: ${statement.slice(0, 300)}\nCausa: ${error.message}`);
            }
          }
          await conn.query('INSERT INTO schema_migrations (filename) VALUES (?)', [file]);
          logger.log(`Migración aplicada: ${file}`);
          continue;
        }

        const statements = parseSqlStatements(sql);
        for (const statement of statements) {
          try {
            await conn.query(statement);
          } catch (error) {
            throw new Error(`Migración fallida: ${file}\nSentencia: ${statement.slice(0, 300)}\nCausa: ${error.message}`);
          }
        }
        await conn.query('INSERT INTO schema_migrations (filename) VALUES (?)', [file]);
        logger.log(`Migración aplicada: ${file}`);
      }
    } finally {
      await conn.query('SELECT RELEASE_LOCK(?) AS released', [lockName]).catch(() => {});
    }
  } finally {
    conn.release();
  }
}
