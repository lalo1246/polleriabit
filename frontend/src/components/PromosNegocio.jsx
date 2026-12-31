import { useCallback, useEffect, useMemo, useState } from 'react';
import { useParams } from 'react-router-dom';
import { apiFetch, ApiError } from '../api.js';
import { useAuth } from '../auth/AuthContext.jsx';
import PanelLayout from './PanelLayout.jsx';
import Modal from './Modal.jsx';
import { SITE } from '../config.js';
import { formatearCantidad, formatearPrecio } from '../format.js';

const { textos } = SITE;
const t = textos.promos;

function filaVacia() {
  return { producto_id: '', cantidad: '' };
}

function promoVacia() {
  return { nombre: '', precio: '', activo: true, items: [filaVacia(), filaVacia()] };
}

function mensajeError(error, fallback) {
  if (error instanceof ApiError && error.status === 0) return textos.login.errorServidor;
  if (error instanceof ApiError && error.message) return error.message;
  return fallback;
}

export default function PromosNegocio({ superadminMode = false }) {
  const { usuario } = useAuth();
  const parametros = useParams();
  const negocioId = superadminMode ? Number(parametros.id) : usuario.negocio_id;
  const base = superadminMode ? `/api/negocios/${negocioId}` : '/api';
  const puedeEditar = usuario.rol === 'dueno' || (superadminMode && usuario.rol === 'superadmin');

  const [negocioNombre, setNegocioNombre] = useState(usuario.negocio_nombre || '');
  const [promos, setPromos] = useState([]);
  const [productos, setProductos] = useState([]);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState('');
  const [aviso, setAviso] = useState('');
  const [errorModal, setErrorModal] = useState('');
  const [ocupado, setOcupado] = useState(false);
  const [busqueda, setBusqueda] = useState('');
  const [filtro, setFiltro] = useState('todos');

  const [modalPromo, setModalPromo] = useState(false);
  const [editandoId, setEditandoId] = useState(null);
  const [form, setForm] = useState(promoVacia());
  const [formInicial, setFormInicial] = useState(promoVacia());

  const cargar = useCallback(async () => {
    setError('');
    try {
      const pedidos = [
        apiFetch(`${base}/promos`),
        apiFetch(`${base}/productos`),
      ];
      if (superadminMode) pedidos.push(apiFetch(`/api/negocios/${negocioId}`));
      const [listaPromos, listaProductos, negocio] = await Promise.all(pedidos);
      setPromos(Array.isArray(listaPromos) ? listaPromos : []);
      setProductos(Array.isArray(listaProductos) ? listaProductos : []);
      if (superadminMode && negocio) setNegocioNombre(negocio.nombre);
    } catch (err) {
      setError(mensajeError(err, t.errorCarga));
    } finally {
      setCargando(false);
    }
  }, [base, negocioId, superadminMode]);

  useEffect(() => { cargar(); }, [cargar]);

  const promosFiltradas = useMemo(() => {
    const texto = busqueda.trim().toLowerCase();
    return promos.filter((promo) => {
      const activa = Number(promo.activo) === 1;
      if (filtro === 'activas' && !activa) return false;
      if (filtro === 'inactivas' && activa) return false;
      if (!texto) return true;
      return promo.nombre.toLowerCase().includes(texto)
        || promo.items.some((item) => String(item.producto_nombre).toLowerCase().includes(texto));
    });
  }, [promos, busqueda, filtro]);

  const abrirNueva = () => {
    const inicial = promoVacia();
    setEditandoId(null);
    setForm(inicial);
    setFormInicial(inicial);
    setErrorModal('');
    setAviso('');
    setModalPromo(true);
  };

  const abrirEdicion = (promo) => {
    const inicial = {
      nombre: promo.nombre,
      precio: promo.precio,
      activo: Boolean(Number(promo.activo)),
      items: promo.items.length
        ? promo.items.map((item) => ({ producto_id: String(item.producto_id), cantidad: String(Number(item.cantidad)) }))
        : [filaVacia(), filaVacia()],
    };
    setEditandoId(promo.id);
    setForm(inicial);
    setFormInicial(inicial);
    setErrorModal('');
    setAviso('');
    setModalPromo(true);
  };

  const cerrarModal = () => {
    setModalPromo(false);
    setEditandoId(null);
    setErrorModal('');
  };

  const actualizarFila = (indice, campo, valor) => {
    setForm((actual) => ({
      ...actual,
      items: actual.items.map((item, i) => (i === indice ? { ...item, [campo]: valor } : item)),
    }));
  };

  const agregarFila = () => {
    setForm((actual) => ({ ...actual, items: [...actual.items, filaVacia()] }));
  };

  const quitarFila = (indice) => {
    setForm((actual) => ({ ...actual, items: actual.items.filter((_, i) => i !== indice) }));
  };

  const validarForm = () => {
    if (!form.nombre.trim()) return t.sinNombre;
    if (form.precio === '' || !/^\d{1,8}(\.\d{1,2})?$/.test(String(form.precio).trim())) return t.sinPrecio;
    const filas = form.items.filter((item) => item.producto_id !== '' || String(item.cantidad).trim() !== '');
    if (filas.length < 2) return t.minimoDos;
    const vistos = new Set();
    for (const fila of filas) {
      if (!fila.producto_id) return t.faltaProducto;
      const productoId = Number(fila.producto_id);
      if (vistos.has(productoId)) return t.repetido;
      vistos.add(productoId);
      const cantidad = String(fila.cantidad).trim();
      if (!/^\d{1,7}(\.\d{1,3})?$/.test(cantidad) || Number(cantidad) <= 0) return t.solaCantidad;
      const producto = productos.find((p) => Number(p.id) === productoId);
      if (producto?.unidad_venta === 'unidad' && !/^\d+$/.test(cantidad)) return t.cantidadUnidad;
    }
    return '';
  };

  const guardar = async (event) => {
    event.preventDefault();
    const validacion = validarForm();
    if (validacion) {
      setErrorModal(validacion);
      return;
    }
    setOcupado(true);
    setErrorModal('');
    setError('');
    setAviso('');
    const items = form.items
      .filter((item) => item.producto_id !== '' || String(item.cantidad).trim() !== '')
      .map((item) => ({ producto_id: Number(item.producto_id), cantidad: String(item.cantidad).trim() }));
    const body = {
      nombre: form.nombre.trim(),
      precio: String(form.precio).trim(),
      activo: form.activo,
      items,
    };
    try {
      if (editandoId) {
        await apiFetch(`${base}/promos/${editandoId}`, { method: 'PATCH', body });
      } else {
        await apiFetch(`${base}/promos`, { method: 'POST', body });
      }
      cerrarModal();
      setAviso(t.guardado);
      await cargar();
    } catch (err) {
      setErrorModal(mensajeError(err, t.errorGuardar));
    } finally {
      setOcupado(false);
    }
  };

  const cambiarActivo = async (promo) => {
    setOcupado(true);
    setError('');
    setAviso('');
    try {
      await apiFetch(`${base}/promos/${promo.id}`, {
        method: 'PATCH',
        body: { activo: !Number(promo.activo) },
      });
      await cargar();
    } catch (err) {
      setError(mensajeError(err, t.errorGuardar));
    } finally {
      setOcupado(false);
    }
  };

  const hayCambios = JSON.stringify(form) !== JSON.stringify(formInicial);

  return (
    <PanelLayout negocioNombre={negocioNombre}>
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-sm font-semibold text-hoja">{t.editando}: {negocioNombre || '—'}</p>
          <h1 className="font-display mt-1 text-3xl font-extrabold sm:text-4xl">{t.titulo}</h1>
          {!puedeEditar && <p className="mt-2 text-sm text-texto-suave">{t.soloLectura}</p>}
        </div>
        {puedeEditar && (
          <button
            type="button"
            onClick={abrirNueva}
            disabled={productos.length < 2}
            className="inline-flex min-h-12 items-center justify-center rounded-full bg-tinta px-5 text-base font-semibold text-papel disabled:opacity-50"
          >
            {t.nueva}
          </button>
        )}
      </div>

      {puedeEditar && productos.length < 2 && <p className="mt-3 text-sm text-texto-suave">{t.sinProductos}</p>}
      {error && <p role="alert" className="mt-5 rounded-xl border border-error bg-error-fondo px-4 py-3 text-base text-error">{error}</p>}
      {aviso && <p role="status" className="mt-5 rounded-xl border border-hoja/30 bg-hoja/10 px-4 py-3 text-base text-hoja">{aviso}</p>}

      <div className="mt-6 flex flex-col gap-3 sm:flex-row">
        <label className="sr-only" htmlFor="buscar-promos">{t.buscador}</label>
        <input
          id="buscar-promos"
          type="search"
          value={busqueda}
          onChange={(event) => setBusqueda(event.target.value)}
          placeholder={t.buscador}
          className="min-h-12 flex-1 rounded-xl border border-borde bg-superficie px-4 text-base outline-none focus:border-cartel"
        />
        <label className="sr-only" htmlFor="filtro-promos">Filtro</label>
        <select
          id="filtro-promos"
          value={filtro}
          onChange={(event) => setFiltro(event.target.value)}
          className="min-h-12 rounded-xl border border-borde bg-superficie px-3 text-base outline-none focus:border-cartel sm:w-44"
        >
          <option value="todos">{t.filtroTodos}</option>
          <option value="activas">{t.filtroActivas}</option>
          <option value="inactivas">{t.filtroInactivas}</option>
        </select>
      </div>

      <section className="mt-4">
        {cargando ? (
          <p className="text-texto-suave">{textos.panel.cargando}</p>
        ) : promos.length === 0 ? (
          <p className="rounded-2xl border border-dashed border-tinta/20 bg-superficie p-6 text-center text-texto-suave">{t.sinDatos}</p>
        ) : promosFiltradas.length === 0 ? (
          <p className="rounded-2xl border border-dashed border-tinta/20 bg-superficie p-6 text-center text-texto-suave">{t.sinResultados}</p>
        ) : (
          <ul className="space-y-2">
            {promosFiltradas.map((promo) => (
              <li key={promo.id} className="rounded-2xl border border-tinta/15 bg-superficie p-3 sm:p-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="truncate text-base font-bold sm:text-lg">{promo.nombre}</h2>
                      <span className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold ${Number(promo.activo) ? 'bg-hoja/10 text-hoja' : 'bg-cartel/10 text-cartel'}`}>
                        {Number(promo.activo) ? t.activa : t.inactiva}
                      </span>
                    </div>
                    <p className="mt-1 text-base font-bold text-tinta">{formatearPrecio(promo.precio)}</p>
                    <ul className="mt-1 space-y-0.5 text-sm text-texto-suave">
                      {promo.items.map((item) => (
                        <li key={item.id}>
                          {formatearCantidad(item.cantidad, item.unidad_venta)} × {item.producto_nombre}
                        </li>
                      ))}
                    </ul>
                  </div>
                  {puedeEditar && (
                    <div className="flex shrink-0 flex-col gap-2 sm:flex-row">
                      <button
                        type="button"
                        onClick={() => abrirEdicion(promo)}
                        className="inline-flex min-h-10 items-center justify-center rounded-full border border-tinta/20 px-3 text-sm font-semibold text-tinta"
                      >
                        {t.editar}
                      </button>
                      <button
                        type="button"
                        disabled={ocupado}
                        onClick={() => cambiarActivo(promo)}
                        className="inline-flex min-h-10 items-center justify-center rounded-full bg-tinta px-3 text-sm font-semibold text-papel disabled:opacity-60"
                      >
                        {Number(promo.activo) ? t.desactivar : t.activar}
                      </button>
                    </div>
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      {modalPromo && (
        <Modal
          titulo={editandoId ? t.modalEditar : t.modalNueva}
          onClose={cerrarModal}
          hayCambios={hayCambios}
          ocupado={ocupado}
          footer={(
            <button
              type="submit"
              form="form-promo"
              disabled={ocupado}
              className="inline-flex min-h-12 w-full items-center justify-center rounded-full bg-cartel px-6 text-base font-semibold text-white disabled:opacity-60"
            >
              {ocupado ? t.guardando : (editandoId ? t.guardarCambios : t.guardar)}
            </button>
          )}
        >
          <form id="form-promo" onSubmit={guardar} className="space-y-4">
            <div className="space-y-2">
              <label htmlFor="promo-nombre" className="block text-sm font-semibold">{t.nombre}</label>
              <input id="promo-nombre" required maxLength={150} value={form.nombre}
                onChange={(e) => setForm({ ...form, nombre: e.target.value })}
                className="min-h-12 w-full rounded-xl border border-borde bg-papel px-4 text-base outline-none focus:border-cartel" />
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <label htmlFor="promo-precio" className="block text-sm font-semibold">{t.precio}</label>
                <input id="promo-precio" required inputMode="decimal" value={form.precio}
                  onChange={(e) => setForm({ ...form, precio: e.target.value })}
                  className="min-h-12 w-full rounded-xl border border-borde bg-papel px-4 text-base outline-none focus:border-cartel" />
              </div>
              <label className="flex min-h-12 items-center gap-3 self-end rounded-xl border border-borde bg-papel px-4 text-base">
                <input type="checkbox" className="h-5 w-5 accent-cartel" checked={form.activo}
                  onChange={(e) => setForm({ ...form, activo: e.target.checked })} />
                {t.activo}
              </label>
            </div>

            <div>
              <div className="flex items-center justify-between gap-3">
                <h3 className="font-semibold">{t.productos}</h3>
                <button type="button" onClick={agregarFila}
                  className="min-h-11 rounded-full border border-tinta/20 px-4 text-sm font-semibold text-tinta">
                  {t.agregarProducto}
                </button>
              </div>
              <div className="mt-3 space-y-3">
                {form.items.map((item, indice) => {
                  const producto = productos.find((p) => String(p.id) === String(item.producto_id));
                  return (
                    <div key={indice} className="grid gap-2 rounded-2xl border border-tinta/10 bg-papel p-3 sm:grid-cols-[1fr_130px_auto] sm:items-end">
                      <div className="space-y-2">
                        <label className="block text-xs font-semibold text-texto-suave">{t.producto}</label>
                        <select value={item.producto_id}
                          onChange={(e) => actualizarFila(indice, 'producto_id', e.target.value)}
                          className="min-h-12 w-full rounded-xl border border-borde bg-superficie px-3 text-base outline-none focus:border-cartel">
                          <option value="">—</option>
                          {productos.map((p) => (
                            <option key={p.id} value={p.id}>
                              {p.nombre} ({p.unidad_venta === 'kg' ? 'kg' : 'unidad'})
                            </option>
                          ))}
                        </select>
                      </div>
                      <div className="space-y-2">
                        <label className="block text-xs font-semibold text-texto-suave">
                          {t.cantidad}{producto?.unidad_venta === 'unidad' ? ` (${t.cantidadEntera})` : ''}
                        </label>
                        <input inputMode={producto?.unidad_venta === 'unidad' ? 'numeric' : 'decimal'}
                          value={item.cantidad}
                          onChange={(e) => actualizarFila(indice, 'cantidad', e.target.value)}
                          className="min-h-12 w-full rounded-xl border border-borde bg-superficie px-3 text-base outline-none focus:border-cartel" />
                      </div>
                      <button type="button" onClick={() => quitarFila(indice)}
                        className="min-h-12 rounded-full border border-tinta/20 px-4 text-sm font-semibold text-tinta">
                        {t.quitar}
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
            {errorModal && <p role="alert" className="rounded-xl border border-error bg-error-fondo px-4 py-3 text-sm text-error">{errorModal}</p>}
          </form>
        </Modal>
      )}
    </PanelLayout>
  );
}
