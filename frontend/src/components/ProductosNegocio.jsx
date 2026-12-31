import { useCallback, useEffect, useMemo, useState } from 'react';
import { useParams } from 'react-router-dom';
import { apiFetch, ApiError } from '../api.js';
import { useAuth } from '../auth/AuthContext.jsx';
import PanelLayout from './PanelLayout.jsx';
import Modal from './Modal.jsx';
import { SITE } from '../config.js';
import { formatearPrecio, formatearUnidades } from '../format.js';

const { textos } = SITE;
const t = textos.productos;

const PRODUCTO_VACIO = { nombre: '', unidad_venta: 'kg', unidades_por_venta: '1', precio: '' };

function mensajeError(error, fallback) {
  if (error instanceof ApiError && error.status === 0) return textos.login.errorServidor;
  if (error instanceof ApiError && error.message) return error.message;
  return fallback;
}

function etiquetaUnidad(unidad) {
  return unidad === 'kg' ? 'Por kg' : 'Por unidad';
}

function descripcionCatalogo(item) {
  const unidades = item.unidad_venta === 'kg'
    ? etiquetaUnidad(item.unidad_venta)
    : formatearUnidades(item.unidades_que_descuenta);
  return `${unidades} · ${item.insumo_sugerido}`;
}

export default function ProductosNegocio({ superadminMode = false }) {
  const { usuario } = useAuth();
  const parametros = useParams();
  const negocioId = superadminMode ? Number(parametros.id) : usuario.negocio_id;
  const base = superadminMode ? `/api/negocios/${negocioId}` : '/api';
  const puedeEditar = usuario.rol === 'dueno' || (superadminMode && usuario.rol === 'superadmin');

  const [negocioNombre, setNegocioNombre] = useState(usuario.negocio_nombre || '');
  const [productos, setProductos] = useState([]);
  const [catalogo, setCatalogo] = useState([]);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState('');
  const [aviso, setAviso] = useState('');
  const [resultadoCatalogo, setResultadoCatalogo] = useState(null);
  const [ocupado, setOcupado] = useState(false);
  const [errorModal, setErrorModal] = useState('');

  const [busqueda, setBusqueda] = useState('');
  const [filtro, setFiltro] = useState('todos');

  const [modalCatalogo, setModalCatalogo] = useState(false);
  const [seleccion, setSeleccion] = useState({});

  const [modalPropio, setModalPropio] = useState(false);
  const [formPropio, setFormPropio] = useState(PRODUCTO_VACIO);

  const [editando, setEditando] = useState(null);
  const [formEdit, setFormEdit] = useState(PRODUCTO_VACIO);
  const [formEditInicial, setFormEditInicial] = useState(PRODUCTO_VACIO);

  const cargar = useCallback(async () => {
    setError('');
    try {
      const pedidos = [
        apiFetch(`${base}/productos`),
        apiFetch('/api/catalogo-productos'),
      ];
      if (superadminMode) pedidos.push(apiFetch(`/api/negocios/${negocioId}`));
      const [listaProductos, listaCatalogo, negocio] = await Promise.all(pedidos);
      setProductos(Array.isArray(listaProductos) ? listaProductos : []);
      setCatalogo(Array.isArray(listaCatalogo) ? listaCatalogo : []);
      if (superadminMode && negocio) setNegocioNombre(negocio.nombre);
    } catch (err) {
      setError(mensajeError(err, t.errorCarga));
    } finally {
      setCargando(false);
    }
  }, [base, negocioId, superadminMode]);

  useEffect(() => { cargar(); }, [cargar]);

  const vinculados = useMemo(
    () => new Set(productos
      .map((p) => (p.catalogo_producto_id ? Number(p.catalogo_producto_id) : null))
      .filter(Boolean)),
    [productos]
  );

  const catalogoDisponible = useMemo(
    () => catalogo.filter((item) => !vinculados.has(Number(item.id))),
    [catalogo, vinculados]
  );

  const productosFiltrados = useMemo(() => {
    const texto = busqueda.trim().toLowerCase();
    return productos.filter((producto) => {
      const activo = Number(producto.activo) === 1;
      if (filtro === 'activos' && !activo) return false;
      if (filtro === 'inactivos' && activo) return false;
      if (!texto) return true;
      return producto.nombre.toLowerCase().includes(texto)
        || String(producto.insumo_nombre ?? '').toLowerCase().includes(texto);
    });
  }, [productos, busqueda, filtro]);

  const abrirCatalogo = () => {
    setSeleccion({});
    setErrorModal('');
    setAviso('');
    setModalCatalogo(true);
  };

  const toggleSeleccion = (id) => {
    setSeleccion((actual) => {
      const copia = { ...actual };
      if (copia[id]) delete copia[id];
      else copia[id] = { precio: '' };
      return copia;
    });
  };

  const cambiarPrecioSeleccion = (id, precio) => {
    setSeleccion((actual) => ({ ...actual, [id]: { ...actual[id], precio } }));
  };

  const agregarDesdeCatalogo = async () => {
    const items = Object.entries(seleccion).map(([id, valor]) => ({
      catalogo_producto_id: Number(id),
      precio: valor.precio.trim() === '' ? null : valor.precio.trim(),
    }));
    if (!items.length) {
      setErrorModal(t.sinSeleccion);
      return;
    }
    setOcupado(true);
    setErrorModal('');
    setError('');
    setAviso('');
    setResultadoCatalogo(null);
    try {
      const data = await apiFetch(`${base}/productos/desde-catalogo`, {
        method: 'POST',
        body: { items },
      });
      setModalCatalogo(false);
      setSeleccion({});
      setResultadoCatalogo(data);
      if (data.creados.length > 0) setAviso(t.guardado);
      await cargar();
    } catch (err) {
      setErrorModal(mensajeError(err, t.errorGuardar));
    } finally {
      setOcupado(false);
    }
  };

  const abrirPropio = () => {
    setFormPropio({ ...PRODUCTO_VACIO });
    setErrorModal('');
    setAviso('');
    setModalPropio(true);
  };

  const guardarPropio = async (event) => {
    event.preventDefault();
    setOcupado(true);
    setErrorModal('');
    setError('');
    setAviso('');
    try {
      await apiFetch(`${base}/productos`, {
        method: 'POST',
        body: {
          nombre: formPropio.nombre.trim(),
          unidad_venta: formPropio.unidad_venta,
          unidades_por_venta: formPropio.unidades_por_venta,
          precio: formPropio.precio.trim() === '' ? null : formPropio.precio.trim(),
        },
      });
      setModalPropio(false);
      setFormPropio({ ...PRODUCTO_VACIO });
      setAviso(t.guardado);
      await cargar();
    } catch (err) {
      setErrorModal(mensajeError(err, t.errorGuardar));
    } finally {
      setOcupado(false);
    }
  };

  const abrirEdicion = (producto) => {
    const inicial = {
      nombre: producto.nombre,
      unidad_venta: producto.unidad_venta,
      unidades_por_venta: String(Number(producto.unidades_por_venta)),
      precio: producto.precio ?? '',
    };
    setEditando(producto);
    setFormEdit(inicial);
    setFormEditInicial(inicial);
    setErrorModal('');
    setAviso('');
  };

  const guardarEdicion = async (event) => {
    event.preventDefault();
    setOcupado(true);
    setErrorModal('');
    setError('');
    setAviso('');
    try {
      await apiFetch(`${base}/productos/${editando.id}`, {
        method: 'PATCH',
        body: {
          nombre: formEdit.nombre.trim(),
          unidad_venta: formEdit.unidad_venta,
          unidades_por_venta: formEdit.unidades_por_venta,
          precio: String(formEdit.precio ?? '').trim() === '' ? null : String(formEdit.precio).trim(),
        },
      });
      setEditando(null);
      setAviso(t.guardado);
      await cargar();
    } catch (err) {
      setErrorModal(mensajeError(err, t.errorGuardar));
    } finally {
      setOcupado(false);
    }
  };

  const cambiarActivo = async (producto) => {
    setOcupado(true);
    setError('');
    setAviso('');
    try {
      await apiFetch(`${base}/productos/${producto.id}`, {
        method: 'PATCH',
        body: { activo: !producto.activo },
      });
      await cargar();
    } catch (err) {
      setError(mensajeError(err, t.errorGuardar));
    } finally {
      setOcupado(false);
    }
  };

  const cambiosPropio = JSON.stringify(formPropio) !== JSON.stringify(PRODUCTO_VACIO);
  const cambiosEdit = JSON.stringify(formEdit) !== JSON.stringify(formEditInicial);

  return (
    <PanelLayout negocioNombre={negocioNombre}>
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-sm font-semibold text-hoja">{t.editando}: {negocioNombre || '—'}</p>
          <h1 className="font-display mt-1 text-3xl font-extrabold sm:text-4xl">{t.titulo}</h1>
          {!puedeEditar && <p className="mt-2 text-sm text-texto-suave">{t.soloLectura}</p>}
        </div>
        {puedeEditar && (
          <div className="flex flex-col gap-2 sm:flex-row">
            <button
              type="button"
              onClick={abrirCatalogo}
              className="inline-flex min-h-12 items-center justify-center rounded-full bg-tinta px-5 text-base font-semibold text-papel"
            >
              {t.agregarDelCatalogo}
            </button>
            <button
              type="button"
              onClick={abrirPropio}
              className="inline-flex min-h-12 items-center justify-center rounded-full border border-tinta/25 px-5 text-base font-semibold text-tinta"
            >
              {t.productoPropio}
            </button>
          </div>
        )}
      </div>

      {error && <p role="alert" className="mt-5 rounded-xl border border-error bg-error-fondo px-4 py-3 text-base text-error">{error}</p>}
      {aviso && <p role="status" className="mt-5 rounded-xl border border-hoja/30 bg-hoja/10 px-4 py-3 text-base text-hoja">{aviso}</p>}

      {resultadoCatalogo && (
        <div className="mt-4 rounded-2xl border border-hoja/30 bg-superficie p-4 text-sm">
          <p className="font-semibold text-hoja">{t.creados}: {resultadoCatalogo.creados.length}</p>
          {resultadoCatalogo.existentes.length > 0 && (
            <div className="mt-2 text-texto-suave">
              <p className="font-semibold text-tinta">{t.existentes}:</p>
              <ul className="mt-1 list-inside list-disc">
                {resultadoCatalogo.existentes.map((item) => (
                  <li key={item.catalogo_producto_id}>
                    {item.catalogo_nombre} ({item.motivo === 'ya_vinculado' ? t.motivoYaVinculado : t.motivoNombreExistente})
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}

      <div className="mt-6 flex flex-col gap-3 sm:flex-row">
        <label className="sr-only" htmlFor="buscar-productos">{t.buscador}</label>
        <input
          id="buscar-productos"
          type="search"
          value={busqueda}
          onChange={(event) => setBusqueda(event.target.value)}
          placeholder={t.buscador}
          className="min-h-12 flex-1 rounded-xl border border-borde bg-superficie px-4 text-base outline-none focus:border-cartel"
        />
        <label className="sr-only" htmlFor="filtro-productos">Filtro</label>
        <select
          id="filtro-productos"
          value={filtro}
          onChange={(event) => setFiltro(event.target.value)}
          className="min-h-12 rounded-xl border border-borde bg-superficie px-3 text-base outline-none focus:border-cartel sm:w-44"
        >
          <option value="todos">{t.filtroTodos}</option>
          <option value="activos">{t.filtroActivos}</option>
          <option value="inactivos">{t.filtroInactivos}</option>
        </select>
      </div>

      <section className="mt-4">
        {cargando ? (
          <p className="text-texto-suave">{textos.panel.cargando}</p>
        ) : productos.length === 0 ? (
          <p className="rounded-2xl border border-dashed border-tinta/20 bg-superficie p-6 text-center text-texto-suave">{t.sinDatos}</p>
        ) : productosFiltrados.length === 0 ? (
          <p className="rounded-2xl border border-dashed border-tinta/20 bg-superficie p-6 text-center text-texto-suave">{t.sinResultados}</p>
        ) : (
          <ul className="space-y-2">
            {productosFiltrados.map((producto) => {
              const sinPrecio = producto.precio === null || producto.precio === undefined;
              return (
                <li key={producto.id} className="rounded-2xl border border-tinta/15 bg-superficie p-3 sm:p-4">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <h2 className="truncate text-base font-bold sm:text-lg">{producto.nombre}</h2>
                        <span className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold ${Number(producto.activo) ? 'bg-hoja/10 text-hoja' : 'bg-cartel/10 text-cartel'}`}>
                          {Number(producto.activo) ? t.activo : t.inactivo}
                        </span>
                        <span className="inline-flex rounded-full bg-papel px-2.5 py-0.5 text-xs font-semibold text-texto-suave">
                          {producto.catalogo_producto_id ? t.catalogo : t.propio}
                        </span>
                      </div>
                      <p className="mt-1 text-sm text-texto-suave">
                        {producto.unidad_venta === 'kg'
                          ? etiquetaUnidad(producto.unidad_venta)
                          : formatearUnidades(producto.unidades_por_venta)}
                        {producto.insumo_nombre ? ` · ${t.insumo}: ${producto.insumo_nombre}` : ''}
                      </p>
                      <p className="mt-1 text-base font-bold text-tinta">{formatearPrecio(producto.precio)}</p>
                    </div>
                    {puedeEditar && (
                      <div className="flex shrink-0 flex-col gap-2 sm:flex-row">
                        <button
                          type="button"
                          onClick={() => abrirEdicion(producto)}
                          className="inline-flex min-h-10 items-center justify-center rounded-full border border-tinta/20 px-3 text-sm font-semibold text-tinta"
                        >
                          {t.editar}
                        </button>
                        <button
                          type="button"
                          disabled={ocupado || (!Number(producto.activo) && sinPrecio)}
                          title={!Number(producto.activo) && sinPrecio ? t.precioOpcional : undefined}
                          onClick={() => cambiarActivo(producto)}
                          className="inline-flex min-h-10 items-center justify-center rounded-full bg-tinta px-3 text-sm font-semibold text-papel disabled:opacity-40"
                        >
                          {Number(producto.activo) ? t.desactivar : t.activar}
                        </button>
                      </div>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      {modalCatalogo && (
        <Modal
          titulo={t.modalCatalogo}
          onClose={() => setModalCatalogo(false)}
          hayCambios={Object.keys(seleccion).length > 0}
          ocupado={ocupado}
          footer={(
            <button
              type="button"
              onClick={agregarDesdeCatalogo}
              disabled={ocupado || Object.keys(seleccion).length === 0}
              className="inline-flex min-h-12 w-full items-center justify-center rounded-full bg-cartel px-6 text-base font-semibold text-white disabled:opacity-60"
            >
              {ocupado ? t.guardando : `${t.agregarSeleccionados} (${Object.keys(seleccion).length})`}
            </button>
          )}
        >
          <p className="text-sm text-texto-suave">{t.modalCatalogoAyuda}</p>
          {errorModal && <p role="alert" className="mt-4 rounded-xl border border-error bg-error-fondo px-4 py-3 text-sm text-error">{errorModal}</p>}
          {catalogoDisponible.length === 0 ? (
            <p className="mt-4 text-sm text-texto-suave">{t.sinCatalogo}</p>
          ) : (
            <div className="mt-4 space-y-2">
              {catalogoDisponible.map((item) => {
                const seleccionado = seleccion[item.id];
                return (
                  <div key={item.id} className="rounded-2xl border border-tinta/15 bg-papel p-3">
                    <label className="flex min-h-12 items-start gap-3">
                      <input
                        type="checkbox"
                        className="mt-1 h-5 w-5 shrink-0 accent-cartel"
                        checked={Boolean(seleccionado)}
                        onChange={() => toggleSeleccion(item.id)}
                      />
                      <span className="min-w-0 flex-1">
                        <span className="block font-semibold text-tinta">{item.nombre}</span>
                        <span className="block text-xs text-texto-suave">{descripcionCatalogo(item)}</span>
                      </span>
                    </label>
                    {seleccionado && (
                      <div className="mt-2 sm:pl-8">
                        <label className="block text-xs font-semibold text-texto-suave" htmlFor={`precio-cat-${item.id}`}>
                          {t.precio}
                        </label>
                        <input
                          id={`precio-cat-${item.id}`}
                          inputMode="decimal"
                          value={seleccionado.precio}
                          onChange={(event) => cambiarPrecioSeleccion(item.id, event.target.value)}
                          placeholder={t.precioPlaceholder}
                          className="mt-1 min-h-12 w-full rounded-xl border border-borde bg-superficie px-4 text-base outline-none focus:border-cartel"
                        />
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </Modal>
      )}

      {modalPropio && (
        <Modal
          titulo={t.modalPropio}
          onClose={() => setModalPropio(false)}
          hayCambios={cambiosPropio}
          ocupado={ocupado}
          footer={(
            <button
              type="submit"
              form="form-producto-propio"
              disabled={ocupado}
              className="inline-flex min-h-12 w-full items-center justify-center rounded-full bg-cartel px-6 text-base font-semibold text-white disabled:opacity-60"
            >
              {ocupado ? t.guardando : t.guardar}
            </button>
          )}
        >
          <form id="form-producto-propio" onSubmit={guardarPropio} className="space-y-4">
            <div className="space-y-2">
              <label htmlFor="prod-nombre" className="block text-sm font-semibold">{t.nombre}</label>
              <input id="prod-nombre" required maxLength={150} value={formPropio.nombre}
                onChange={(e) => setFormPropio({ ...formPropio, nombre: e.target.value })}
                className="min-h-12 w-full rounded-xl border border-borde bg-papel px-4 text-base outline-none focus:border-cartel" />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-2">
                <label htmlFor="prod-unidad" className="block text-sm font-semibold">{t.unidadVenta}</label>
                <select id="prod-unidad" value={formPropio.unidad_venta}
                  onChange={(e) => setFormPropio({ ...formPropio, unidad_venta: e.target.value })}
                  className="min-h-12 w-full rounded-xl border border-borde bg-papel px-3 text-base outline-none focus:border-cartel">
                  <option value="kg">{t.kg}</option>
                  <option value="unidad">{t.unidad}</option>
                </select>
              </div>
              <div className="space-y-2">
                <label htmlFor="prod-unidades" className="block text-sm font-semibold">{t.unidadesPorVenta}</label>
                <input id="prod-unidades" inputMode="decimal" required value={formPropio.unidades_por_venta}
                  onChange={(e) => setFormPropio({ ...formPropio, unidades_por_venta: e.target.value })}
                  className="min-h-12 w-full rounded-xl border border-borde bg-papel px-4 text-base outline-none focus:border-cartel" />
              </div>
            </div>
            <div className="space-y-2">
              <label htmlFor="prod-precio" className="block text-sm font-semibold">{t.precioOpcional}</label>
              <input id="prod-precio" inputMode="decimal" value={formPropio.precio}
                onChange={(e) => setFormPropio({ ...formPropio, precio: e.target.value })}
                className="min-h-12 w-full rounded-xl border border-borde bg-papel px-4 text-base outline-none focus:border-cartel" />
            </div>
            {errorModal && <p role="alert" className="rounded-xl border border-error bg-error-fondo px-4 py-3 text-sm text-error">{errorModal}</p>}
          </form>
        </Modal>
      )}

      {editando && (
        <Modal
          titulo={t.modalEditar}
          onClose={() => setEditando(null)}
          hayCambios={cambiosEdit}
          ocupado={ocupado}
          footer={(
            <button
              type="submit"
              form="form-producto-editar"
              disabled={ocupado}
              className="inline-flex min-h-12 w-full items-center justify-center rounded-full bg-cartel px-6 text-base font-semibold text-white disabled:opacity-60"
            >
              {ocupado ? t.guardando : t.guardarCambios}
            </button>
          )}
        >
          <form id="form-producto-editar" onSubmit={guardarEdicion} className="space-y-4">
            <div className="space-y-2">
              <label htmlFor="edit-nombre" className="block text-sm font-semibold">{t.nombre}</label>
              <input id="edit-nombre" required maxLength={150} value={formEdit.nombre}
                onChange={(e) => setFormEdit({ ...formEdit, nombre: e.target.value })}
                className="min-h-12 w-full rounded-xl border border-borde bg-papel px-4 text-base outline-none focus:border-cartel" />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-2">
                <label htmlFor="edit-unidad" className="block text-sm font-semibold">{t.unidadVenta}</label>
                <select id="edit-unidad" value={formEdit.unidad_venta}
                  onChange={(e) => setFormEdit({ ...formEdit, unidad_venta: e.target.value })}
                  className="min-h-12 w-full rounded-xl border border-borde bg-papel px-3 text-base outline-none focus:border-cartel">
                  <option value="kg">{t.kg}</option>
                  <option value="unidad">{t.unidad}</option>
                </select>
              </div>
              <div className="space-y-2">
                <label htmlFor="edit-unidades" className="block text-sm font-semibold">{t.unidadesPorVenta}</label>
                <input id="edit-unidades" inputMode="decimal" required value={formEdit.unidades_por_venta}
                  onChange={(e) => setFormEdit({ ...formEdit, unidades_por_venta: e.target.value })}
                  className="min-h-12 w-full rounded-xl border border-borde bg-papel px-4 text-base outline-none focus:border-cartel" />
              </div>
            </div>
            <div className="space-y-2">
              <label htmlFor="edit-precio" className="block text-sm font-semibold">{t.precioOpcional}</label>
              <input id="edit-precio" inputMode="decimal" value={formEdit.precio}
                onChange={(e) => setFormEdit({ ...formEdit, precio: e.target.value })}
                className="min-h-12 w-full rounded-xl border border-borde bg-papel px-4 text-base outline-none focus:border-cartel" />
            </div>
            {errorModal && <p role="alert" className="rounded-xl border border-error bg-error-fondo px-4 py-3 text-sm text-error">{errorModal}</p>}
          </form>
        </Modal>
      )}
    </PanelLayout>
  );
}
