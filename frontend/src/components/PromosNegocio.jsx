import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { apiFetch, ApiError } from '../api.js';
import { useAuth } from '../auth/AuthContext.jsx';
import { SITE } from '../config.js';

const { textos } = SITE;
const t = textos.promos;

function mensajeError(error, fallback) {
  if (error instanceof ApiError && error.status === 0) return textos.login.errorServidor;
  if (error instanceof ApiError && error.message) return error.message;
  return fallback;
}

function filaVacia() {
  return { producto_id: '', cantidad: '' };
}

function promoVacia() {
  return { nombre: '', precio: '', activo: true, items: [filaVacia(), filaVacia()] };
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
  const [errorForm, setErrorForm] = useState('');
  const [ocupado, setOcupado] = useState(false);

  const [mostrandoForm, setMostrandoForm] = useState(false);
  const [editandoId, setEditandoId] = useState(null);
  const [form, setForm] = useState(promoVacia());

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

  const abrirNueva = () => {
    setEditandoId(null);
    setForm(promoVacia());
    setErrorForm('');
    setAviso('');
    setMostrandoForm(true);
  };

  const abrirEdicion = (promo) => {
    setEditandoId(promo.id);
    setForm({
      nombre: promo.nombre,
      precio: promo.precio,
      activo: Boolean(promo.activo),
      items: promo.items.length
        ? promo.items.map((item) => ({ producto_id: String(item.producto_id), cantidad: String(item.cantidad) }))
        : [filaVacia(), filaVacia()],
    });
    setErrorForm('');
    setAviso('');
    setMostrandoForm(true);
  };

  const cerrarForm = () => {
    setMostrandoForm(false);
    setEditandoId(null);
    setForm(promoVacia());
    setErrorForm('');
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
    if (!form.nombre.trim()) return 'Ingresá un nombre para la promo.';
    if (form.precio === '' || !/^\d{1,8}(\.\d{1,2})?$/.test(String(form.precio).trim())) {
      return 'Ingresá un precio fijo válido.';
    }
    const filas = form.items.filter((item) => item.producto_id !== '' || String(item.cantidad).trim() !== '');
    if (filas.length < 2) return t.minimoDos;
    const vistos = new Set();
    for (const fila of filas) {
      if (!fila.producto_id) return 'Elegí un producto en cada fila.';
      const productoId = Number(fila.producto_id);
      if (vistos.has(productoId)) return t.minimoDos;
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
      setErrorForm(validacion);
      return;
    }
    setOcupado(true);
    setErrorForm('');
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
      setMostrandoForm(false);
      setEditandoId(null);
      setForm(promoVacia());
      setAviso(t.guardado);
      await cargar();
    } catch (err) {
      setErrorForm(mensajeError(err, t.errorGuardar));
    } finally {
      setOcupado(false);
    }
  };

  const cambiarActivo = async (promo) => {
    setOcupado(true);
    setError('');
    setErrorForm('');
    try {
      await apiFetch(`${base}/promos/${promo.id}`, {
        method: 'PATCH',
        body: { activo: !promo.activo },
      });
      await cargar();
    } catch (err) {
      setErrorForm(mensajeError(err, t.errorGuardar));
    } finally {
      setOcupado(false);
    }
  };

  const volver = superadminMode ? `/panel/negocios/${negocioId}` : '/panel';

  return (
    <div className="min-h-screen bg-papel">
      <header className="border-b border-tinta/15 bg-superficie">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-5 py-4 sm:px-8">
          <span className="font-display text-2xl font-extrabold tracking-tight text-cartel">{SITE.nombre}</span>
          <Link
            to={volver}
            className="inline-flex min-h-11 items-center rounded-full border border-tinta/20 px-4 text-sm font-semibold text-tinta"
          >
            {t.volver}
          </Link>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-5 py-8 sm:px-8 sm:py-12">
        <p className="text-sm font-semibold text-hoja">{t.editando}: {negocioNombre || '—'}</p>
        <div className="mt-1 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <h1 className="font-display text-3xl font-extrabold sm:text-4xl">{t.titulo}</h1>
          {!puedeEditar && <p className="text-sm text-texto-suave">{t.soloLectura}</p>}
        </div>

        {error && <p role="alert" className="mt-6 rounded-xl border border-error bg-error-fondo px-4 py-3 text-base text-error">{error}</p>}
        {aviso && <p role="status" className="mt-6 rounded-xl border border-hoja/30 bg-hoja/10 px-4 py-3 text-base text-hoja">{aviso}</p>}
        {errorForm && <p role="alert" className="mt-4 rounded-xl border border-error bg-error-fondo px-4 py-3 text-base text-error">{errorForm}</p>}

        {cargando ? (
          <p className="mt-8 text-texto-suave">{textos.panel.cargando}</p>
        ) : (
          <>
            {puedeEditar && (
              <div className="mt-6">
                {!mostrandoForm ? (
                  <button
                    type="button"
                    onClick={abrirNueva}
                    disabled={productos.length < 2}
                    className="inline-flex min-h-12 w-full items-center justify-center rounded-full bg-tinta px-6 text-base font-semibold text-papel disabled:opacity-50 sm:w-auto"
                  >
                    {t.nueva}
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={cerrarForm}
                    className="inline-flex min-h-12 w-full items-center justify-center rounded-full border border-tinta/20 px-6 text-base font-semibold text-tinta sm:w-auto"
                  >
                    {t.cancelar}
                  </button>
                )}
                {productos.length < 2 && <p className="mt-2 text-sm text-texto-suave">{t.sinProductos}</p>}
              </div>
            )}

            {mostrandoForm && puedeEditar && (
              <form onSubmit={guardar} className="mt-6 rounded-3xl border border-tinta/15 bg-superficie p-5 sm:p-6">
                <h2 className="font-display text-xl font-extrabold">{editandoId ? t.editar : t.nueva}</h2>
                <div className="mt-4 grid gap-4 sm:grid-cols-2">
                  <div className="space-y-2 sm:col-span-2">
                    <label htmlFor="promo-nombre" className="block text-sm font-semibold">{t.nombre}</label>
                    <input id="promo-nombre" required maxLength={150} value={form.nombre}
                      onChange={(e) => setForm({ ...form, nombre: e.target.value })}
                      className="min-h-12 w-full rounded-xl border border-borde bg-papel px-4 text-base outline-none focus:border-cartel" />
                  </div>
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

                <div className="mt-6">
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
                        <div key={indice} className="grid gap-2 rounded-2xl border border-tinta/10 bg-papel p-3 sm:grid-cols-[1fr_120px_auto] sm:items-end">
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
                              {t.cantidad}{producto?.unidad_venta === 'unidad' ? ' (entera)' : ''}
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

                <button type="submit" disabled={ocupado}
                  className="mt-5 inline-flex min-h-12 w-full items-center justify-center rounded-full bg-cartel px-6 text-base font-semibold text-white disabled:opacity-60 sm:w-auto">
                  {ocupado ? t.guardando : t.guardar}
                </button>
              </form>
            )}

            <section className="mt-8">
              <h2 className="font-display text-xl font-extrabold">{t.titulo} ({promos.length})</h2>
              {promos.length === 0 ? (
                <p className="mt-4 text-texto-suave">{t.sinDatos}</p>
              ) : (
                <ul className="mt-4 space-y-4">
                  {promos.map((promo) => (
                    <li key={promo.id} className="rounded-2xl border border-tinta/15 bg-superficie p-5">
                      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                        <div className="min-w-0 space-y-2">
                          <div className="flex flex-wrap items-center gap-2">
                            <h3 className="font-display text-xl font-extrabold">{promo.nombre}</h3>
                            <span className={`inline-flex rounded-full px-3 py-1 text-xs font-semibold ${promo.activo ? 'bg-hoja/10 text-hoja' : 'bg-cartel/10 text-cartel'}`}>
                              {promo.activo ? t.activa : t.inactiva}
                            </span>
                          </div>
                          <p className="text-lg font-bold text-tinta">$ {promo.precio}</p>
                          <ul className="space-y-1 text-sm text-texto-suave">
                            {promo.items.map((item) => (
                              <li key={item.id}>
                                {item.cantidad} × {item.producto_nombre}
                                {item.unidad_venta === 'kg' ? ' (kg)' : ' (unidad)'}
                              </li>
                            ))}
                          </ul>
                        </div>
                        {puedeEditar && (
                          <div className="flex flex-col gap-2 sm:flex-row">
                            <button type="button" onClick={() => abrirEdicion(promo)}
                              className="inline-flex min-h-11 items-center justify-center rounded-full border border-tinta/20 px-5 text-sm font-semibold text-tinta">
                              {t.editar}
                            </button>
                            <button type="button" disabled={ocupado} onClick={() => cambiarActivo(promo)}
                              className="inline-flex min-h-11 items-center justify-center rounded-full bg-tinta px-5 text-sm font-semibold text-papel disabled:opacity-60">
                              {promo.activo ? t.desactivar : t.activar}
                            </button>
                          </div>
                        )}
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </>
        )}
      </main>
    </div>
  );
}
