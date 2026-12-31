import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { apiFetch, ApiError } from '../api.js';
import { useAuth } from '../auth/AuthContext.jsx';
import { SITE } from '../config.js';

const { textos } = SITE;
const t = textos.productos;

function mensajeError(error, fallback) {
  if (error instanceof ApiError && error.status === 0) return textos.login.errorServidor;
  if (error instanceof ApiError && error.message) return error.message;
  return fallback;
}

function etiquetaUnidad(unidad) {
  return unidad === 'kg' ? t.kg : t.unidad;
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
  const [errorForm, setErrorForm] = useState('');
  const [ocupado, setOcupado] = useState(false);

  const [seleccionCatalogo, setSeleccionCatalogo] = useState([]);
  const [resultadoCatalogo, setResultadoCatalogo] = useState(null);

  const [form, setForm] = useState({ nombre: '', unidad_venta: 'kg', unidades_por_venta: '1', precio: '' });
  const [mostrandoForm, setMostrandoForm] = useState(false);
  const [editando, setEditando] = useState(null);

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
    () => new Set(productos.map((p) => (p.catalogo_producto_id ? Number(p.catalogo_producto_id) : null)).filter(Boolean)),
    [productos]
  );

  const toggleCatalogo = (id) => {
    setSeleccionCatalogo((actual) =>
      actual.includes(id) ? actual.filter((x) => x !== id) : [...actual, id]
    );
  };

  const agregarDesdeCatalogo = async () => {
    if (!seleccionCatalogo.length) return;
    setOcupado(true);
    setError('');
    setErrorForm('');
    setAviso('');
    setResultadoCatalogo(null);
    try {
      const data = await apiFetch(`${base}/productos/desde-catalogo`, {
        method: 'POST',
        body: { catalogo_ids: seleccionCatalogo },
      });
      setResultadoCatalogo(data);
      setSeleccionCatalogo([]);
      await cargar();
    } catch (err) {
      setErrorForm(mensajeError(err, t.errorGuardar));
    } finally {
      setOcupado(false);
    }
  };

  const guardarPropio = async (event) => {
    event.preventDefault();
    setOcupado(true);
    setError('');
    setErrorForm('');
    setAviso('');
    try {
      await apiFetch(`${base}/productos`, {
        method: 'POST',
        body: {
          nombre: form.nombre.trim(),
          unidad_venta: form.unidad_venta,
          unidades_por_venta: form.unidades_por_venta,
          precio: form.precio.trim() === '' ? null : form.precio.trim(),
        },
      });
      setForm({ nombre: '', unidad_venta: 'kg', unidades_por_venta: '1', precio: '' });
      setMostrandoForm(false);
      setAviso(t.guardado);
      await cargar();
    } catch (err) {
      setErrorForm(mensajeError(err, t.errorGuardar));
    } finally {
      setOcupado(false);
    }
  };

  const guardarEdicion = async (event) => {
    event.preventDefault();
    setOcupado(true);
    setError('');
    setErrorForm('');
    setAviso('');
    try {
      await apiFetch(`${base}/productos/${editando.id}`, {
        method: 'PATCH',
        body: {
          nombre: editando.nombre.trim(),
          unidad_venta: editando.unidad_venta,
          unidades_por_venta: editando.unidades_por_venta,
          precio: String(editando.precio ?? '').trim() === '' ? null : String(editando.precio).trim(),
        },
      });
      setEditando(null);
      setAviso(t.guardado);
      await cargar();
    } catch (err) {
      setErrorForm(mensajeError(err, t.errorGuardar));
    } finally {
      setOcupado(false);
    }
  };

  const cambiarActivo = async (producto) => {
    setOcupado(true);
    setError('');
    setErrorForm('');
    try {
      await apiFetch(`${base}/productos/${producto.id}`, {
        method: 'PATCH',
        body: { activo: !producto.activo },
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

        {resultadoCatalogo && (
          <div className="mt-6 rounded-2xl border border-hoja/30 bg-superficie p-4 text-sm">
            <p className="font-semibold text-hoja">{t.creados}: {resultadoCatalogo.creados.length}</p>
            {resultadoCatalogo.existentes.length > 0 && (
              <div className="mt-3 text-texto-suave">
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

        {cargando ? (
          <p className="mt-8 text-texto-suave">{textos.panel.cargando}</p>
        ) : (
          <>
            {puedeEditar && (
              <section className="mt-8 grid gap-6 lg:grid-cols-2">
                <div className="rounded-3xl border border-tinta/15 bg-superficie p-5 sm:p-6">
                  <h2 className="font-display text-xl font-extrabold">{t.agregarCatalogo}</h2>
                  <p className="mt-1 text-sm text-texto-suave">{t.catalogoTitulo}</p>
                  <div className="mt-4 space-y-2">
                    {catalogo.length === 0 && <p className="text-sm text-texto-suave">{t.sinCatalogo}</p>}
                    {catalogo.map((item) => {
                      const yaEsta = vinculados.has(Number(item.id));
                      return (
                        <label
                          key={item.id}
                          className={`flex min-h-12 items-start gap-3 rounded-xl border p-3 text-sm ${yaEsta ? 'border-tinta/10 bg-papel/50 text-texto-suave' : 'border-borde bg-papel'}`}
                        >
                          <input
                            type="checkbox"
                            className="mt-1 h-5 w-5 accent-cartel"
                            checked={seleccionCatalogo.includes(Number(item.id))}
                            disabled={yaEsta || ocupado}
                            onChange={() => toggleCatalogo(Number(item.id))}
                          />
                          <span className="flex-1">
                            <span className="font-semibold text-tinta">{item.nombre}</span>
                            <span className="block text-xs text-texto-suave">
                              {etiquetaUnidad(item.unidad_venta)} · {item.unidades_que_descuenta} u. · {item.insumo_sugerido}
                              {yaEsta ? ` · ${t.yaEnNegocio}` : ''}
                            </span>
                          </span>
                        </label>
                      );
                    })}
                  </div>
                  <button
                    type="button"
                    onClick={agregarDesdeCatalogo}
                    disabled={ocupado || seleccionCatalogo.length === 0}
                    className="mt-4 inline-flex min-h-12 w-full items-center justify-center rounded-full bg-tinta px-6 text-base font-semibold text-papel disabled:opacity-50"
                  >
                    {ocupado ? t.guardando : `${t.agregarSeleccionados} (${seleccionCatalogo.length})`}
                  </button>
                </div>

                <div className="rounded-3xl border border-tinta/15 bg-superficie p-5 sm:p-6">
                  <div className="flex items-center justify-between gap-3">
                    <h2 className="font-display text-xl font-extrabold">{t.nuevoPropio}</h2>
                    <button
                      type="button"
                      onClick={() => { setMostrandoForm((v) => !v); setErrorForm(''); }}
                      className="min-h-11 rounded-full border border-tinta/20 px-4 text-sm font-semibold text-tinta"
                    >
                      {mostrandoForm ? t.cancelar : t.nuevoPropio}
                    </button>
                  </div>
                  {mostrandoForm && (
                    <form onSubmit={guardarPropio} className="mt-4 space-y-4">
                      <div className="space-y-2">
                        <label htmlFor="prod-nombre" className="block text-sm font-semibold">{t.nombre}</label>
                        <input id="prod-nombre" required maxLength={150} value={form.nombre}
                          onChange={(e) => setForm({ ...form, nombre: e.target.value })}
                          className="min-h-12 w-full rounded-xl border border-borde bg-papel px-4 text-base outline-none focus:border-cartel" />
                      </div>
                      <div className="grid grid-cols-2 gap-3">
                        <div className="space-y-2">
                          <label htmlFor="prod-unidad" className="block text-sm font-semibold">{t.unidadVenta}</label>
                          <select id="prod-unidad" value={form.unidad_venta}
                            onChange={(e) => setForm({ ...form, unidad_venta: e.target.value })}
                            className="min-h-12 w-full rounded-xl border border-borde bg-papel px-3 text-base outline-none focus:border-cartel">
                            <option value="kg">{t.kg}</option>
                            <option value="unidad">{t.unidad}</option>
                          </select>
                        </div>
                        <div className="space-y-2">
                          <label htmlFor="prod-unidades" className="block text-sm font-semibold">{t.unidadesPorVenta}</label>
                          <input id="prod-unidades" inputMode="decimal" required value={form.unidades_por_venta}
                            onChange={(e) => setForm({ ...form, unidades_por_venta: e.target.value })}
                            className="min-h-12 w-full rounded-xl border border-borde bg-papel px-4 text-base outline-none focus:border-cartel" />
                        </div>
                      </div>
                      <div className="space-y-2">
                        <label htmlFor="prod-precio" className="block text-sm font-semibold">{t.precioOpcional}</label>
                        <input id="prod-precio" inputMode="decimal" value={form.precio}
                          onChange={(e) => setForm({ ...form, precio: e.target.value })}
                          className="min-h-12 w-full rounded-xl border border-borde bg-papel px-4 text-base outline-none focus:border-cartel" />
                      </div>
                      <button type="submit" disabled={ocupado}
                        className="inline-flex min-h-12 w-full items-center justify-center rounded-full bg-cartel px-6 text-base font-semibold text-white disabled:opacity-60">
                        {ocupado ? t.guardando : t.guardar}
                      </button>
                    </form>
                  )}
                </div>
              </section>
            )}

            <section className="mt-8">
              <h2 className="font-display text-xl font-extrabold">{t.titulo} ({productos.length})</h2>
              {productos.length === 0 ? (
                <p className="mt-4 text-texto-suave">{t.sinDatos}</p>
              ) : (
                <ul className="mt-4 space-y-4">
                  {productos.map((producto) => {
                    const sinPrecio = producto.precio === null || producto.precio === undefined;
                    const editandoEste = editando?.id === producto.id;
                    return (
                      <li key={producto.id} className="rounded-2xl border border-tinta/15 bg-superficie p-5">
                        {editandoEste ? (
                          <form onSubmit={guardarEdicion} className="space-y-4">
                            <div className="grid gap-3 sm:grid-cols-2">
                              <div className="space-y-2 sm:col-span-2">
                                <label className="block text-sm font-semibold">{t.nombre}</label>
                                <input required maxLength={150} value={editando.nombre}
                                  onChange={(e) => setEditando({ ...editando, nombre: e.target.value })}
                                  className="min-h-12 w-full rounded-xl border border-borde bg-papel px-4 text-base outline-none focus:border-cartel" />
                              </div>
                              <div className="space-y-2">
                                <label className="block text-sm font-semibold">{t.unidadVenta}</label>
                                <select value={editando.unidad_venta}
                                  onChange={(e) => setEditando({ ...editando, unidad_venta: e.target.value })}
                                  className="min-h-12 w-full rounded-xl border border-borde bg-papel px-3 text-base outline-none focus:border-cartel">
                                  <option value="kg">{t.kg}</option>
                                  <option value="unidad">{t.unidad}</option>
                                </select>
                              </div>
                              <div className="space-y-2">
                                <label className="block text-sm font-semibold">{t.unidadesPorVenta}</label>
                                <input inputMode="decimal" required value={editando.unidades_por_venta}
                                  onChange={(e) => setEditando({ ...editando, unidades_por_venta: e.target.value })}
                                  className="min-h-12 w-full rounded-xl border border-borde bg-papel px-4 text-base outline-none focus:border-cartel" />
                              </div>
                              <div className="space-y-2 sm:col-span-2">
                                <label className="block text-sm font-semibold">{t.precioOpcional}</label>
                                <input inputMode="decimal" value={editando.precio ?? ''}
                                  onChange={(e) => setEditando({ ...editando, precio: e.target.value })}
                                  className="min-h-12 w-full rounded-xl border border-borde bg-papel px-4 text-base outline-none focus:border-cartel" />
                              </div>
                            </div>
                            <div className="flex flex-col gap-2 sm:flex-row">
                              <button type="submit" disabled={ocupado}
                                className="inline-flex min-h-12 items-center justify-center rounded-full bg-cartel px-6 text-base font-semibold text-white disabled:opacity-60">
                                {ocupado ? t.guardando : t.guardar}
                              </button>
                              <button type="button" onClick={() => setEditando(null)}
                                className="inline-flex min-h-12 items-center justify-center rounded-full border border-tinta/20 px-6 text-base font-semibold text-tinta">
                                {t.cancelar}
                              </button>
                            </div>
                          </form>
                        ) : (
                          <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                            <div className="min-w-0 space-y-2">
                              <div className="flex flex-wrap items-center gap-2">
                                <h3 className="font-display text-xl font-extrabold">{producto.nombre}</h3>
                                <span className={`inline-flex rounded-full px-3 py-1 text-xs font-semibold ${producto.activo ? 'bg-hoja/10 text-hoja' : 'bg-cartel/10 text-cartel'}`}>
                                  {producto.activo ? t.activo : t.inactivo}
                                </span>
                                <span className="inline-flex rounded-full bg-papel px-3 py-1 text-xs font-semibold text-texto-suave">
                                  {producto.catalogo_producto_id ? t.catalogo : t.propio}
                                </span>
                              </div>
                              <p className="text-sm text-texto-suave">
                                {etiquetaUnidad(producto.unidad_venta)} · {producto.unidades_por_venta} u. por venta
                                {producto.insumo_nombre ? ` · ${t.insumo}: ${producto.insumo_nombre}` : ''}
                              </p>
                              <p className="text-lg font-bold text-tinta">
                                {sinPrecio ? t.sinPrecio : `$ ${producto.precio}`}
                              </p>
                            </div>
                            {puedeEditar && (
                              <div className="flex flex-col gap-2 sm:flex-row">
                                <button type="button" onClick={() => { setEditando({ ...producto, precio: producto.precio ?? '' }); setErrorForm(''); }}
                                  className="inline-flex min-h-11 items-center justify-center rounded-full border border-tinta/20 px-5 text-sm font-semibold text-tinta">
                                  {t.editar}
                                </button>
                                <button type="button" disabled={ocupado || (!producto.activo && sinPrecio)}
                                  title={!producto.activo && sinPrecio ? t.precioOpcional : undefined}
                                  onClick={() => cambiarActivo(producto)}
                                  className="inline-flex min-h-11 items-center justify-center rounded-full bg-tinta px-5 text-sm font-semibold text-papel disabled:opacity-40">
                                  {producto.activo ? t.desactivar : t.activar}
                                </button>
                              </div>
                            )}
                          </div>
                        )}
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>
          </>
        )}
      </main>
    </div>
  );
}
