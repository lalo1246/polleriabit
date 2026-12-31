import { useCallback, useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { apiFetch, ApiError } from '../api.js';
import { useAuth } from '../auth/AuthContext.jsx';
import PanelLayout from './PanelLayout.jsx';
import Modal from './Modal.jsx';
import { SITE } from '../config.js';
import { formatearCantidad, formatearFecha, formatearPrecio, hoyArgentina } from '../format.js';

const { textos } = SITE;
const t = textos.compras;

function compraVacia() {
  return {
    fecha: hoyArgentina(),
    proveedor_id: '',
    insumo_id: '',
    presentacion: 'kg',
    cantidad_envases: '',
    contenido_por_envase: '',
    costo_total: '',
  };
}

function proveedorVacio() {
  return { nombre: '', telefono: '', observaciones: '' };
}

function mensajeError(error, fallback) {
  if (error instanceof ApiError && error.status === 0) return textos.login.errorServidor;
  if (error instanceof ApiError && error.message) return error.message;
  return fallback;
}

function unidadBaseInsumo(unidad) {
  return unidad === 'kg' || unidad === 'caja' ? 'kg' : 'unidad';
}

function presentacionesPara(unidadBase) {
  return unidadBase === 'kg' ? ['kg', 'caja'] : ['unidad', 'maple'];
}

function etiquetaPresentacion(presentacion) {
  if (presentacion === 'kg') return t.kg;
  if (presentacion === 'unidad') return t.unidad;
  if (presentacion === 'caja') return t.caja;
  return t.maple;
}

function detalleCantidad(compra) {
  const base = formatearCantidad(compra.cantidad, compra.unidad_base);
  if (compra.presentacion !== 'caja' && compra.presentacion !== 'maple') return base;
  const cantidadEnvases = Number(compra.cantidad_envases);
  const nombreEnvase = compra.presentacion === 'caja'
    ? (cantidadEnvases === 1 ? t.caja : t.cajas)
    : (cantidadEnvases === 1 ? t.maple : t.maples);
  const contenido = formatearCantidad(compra.contenido_por_envase, compra.unidad_base);
  return `${cantidadEnvases.toLocaleString('es-AR', { maximumFractionDigits: 3 })} ${nombreEnvase} × ${contenido} = ${base}`;
}

export default function ComprasNegocio({ superadminMode = false }) {
  const { usuario } = useAuth();
  const parametros = useParams();
  const negocioId = superadminMode ? Number(parametros.id) : usuario.negocio_id;
  const base = superadminMode ? `/api/negocios/${negocioId}` : '/api';
  const puedeOperar = !superadminMode && usuario.rol === 'dueno';

  const [negocioNombre, setNegocioNombre] = useState(usuario.negocio_nombre || '');
  const [compras, setCompras] = useState([]);
  const [insumos, setInsumos] = useState([]);
  const [proveedores, setProveedores] = useState([]);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState('');
  const [aviso, setAviso] = useState('');
  const [ocupado, setOcupado] = useState(false);
  const [errorModal, setErrorModal] = useState('');

  const [modalCompra, setModalCompra] = useState(false);
  const [form, setForm] = useState(compraVacia);
  const [formInicial, setFormInicial] = useState(compraVacia);
  const [mostrandoProveedor, setMostrandoProveedor] = useState(false);
  const [proveedorRapido, setProveedorRapido] = useState(proveedorVacio);
  const [guardandoProveedor, setGuardandoProveedor] = useState(false);
  const [errorProveedor, setErrorProveedor] = useState('');
  const [modalAnular, setModalAnular] = useState(null);

  const cargar = useCallback(async () => {
    setError('');
    try {
      const pedidos = [apiFetch(`${base}/compras`)];
      if (puedeOperar) {
        pedidos.push(apiFetch(`${base}/insumos`));
        pedidos.push(apiFetch(`${base}/proveedores`));
      }
      if (superadminMode) pedidos.push(apiFetch(`/api/negocios/${negocioId}`));
      const resultados = await Promise.all(pedidos);
      const listaCompras = resultados[0];
      setCompras(Array.isArray(listaCompras) ? listaCompras : []);
      if (puedeOperar) {
        setInsumos(Array.isArray(resultados[1]) ? resultados[1] : []);
        setProveedores(Array.isArray(resultados[2]) ? resultados[2] : []);
      }
      const negocio = superadminMode ? resultados[1] : null;
      if (superadminMode && negocio) setNegocioNombre(negocio.nombre);
    } catch (err) {
      setError(mensajeError(err, t.errorCarga));
    } finally {
      setCargando(false);
    }
  }, [base, negocioId, puedeOperar, superadminMode]);

  useEffect(() => { cargar(); }, [cargar]);

  const insumoSeleccionado = insumos.find((i) => String(i.id) === String(form.insumo_id));
  const unidadBase = insumoSeleccionado ? unidadBaseInsumo(insumoSeleccionado.unidad) : 'kg';
  const presentaciones = presentacionesPara(unidadBase);
  const esPresentacionBase = form.presentacion === 'kg' || form.presentacion === 'unidad';

  const abrirCompra = () => {
    const inicial = compraVacia();
    setForm(inicial);
    setFormInicial(inicial);
    setMostrandoProveedor(false);
    setProveedorRapido(proveedorVacio());
    setErrorModal('');
    setErrorProveedor('');
    setAviso('');
    setModalCompra(true);
  };

  const cerrarCompra = () => {
    setModalCompra(false);
    setErrorModal('');
    setErrorProveedor('');
  };

  const cambiarInsumo = (valor) => {
    const insumo = insumos.find((i) => String(i.id) === valor);
    const nuevaBase = insumo ? unidadBaseInsumo(insumo.unidad) : 'kg';
    setForm((actual) => ({
      ...actual,
      insumo_id: valor,
      presentacion: nuevaBase,
      contenido_por_envase: '',
    }));
  };

  const guardarProveedorRapido = async () => {
    if (!proveedorRapido.nombre.trim()) {
      setErrorProveedor('Ingresá el nombre del proveedor.');
      return;
    }
    setGuardandoProveedor(true);
    setErrorProveedor('');
    try {
      const creado = await apiFetch(`${base}/proveedores`, {
        method: 'POST',
        body: {
          nombre: proveedorRapido.nombre.trim(),
          telefono: proveedorRapido.telefono.trim() || null,
          observaciones: proveedorRapido.observaciones.trim() || null,
        },
      });
      setProveedores((actual) => [...actual, creado]);
      setForm((actual) => ({ ...actual, proveedor_id: String(creado.id) }));
      setProveedorRapido(proveedorVacio());
      setMostrandoProveedor(false);
    } catch (err) {
      setErrorProveedor(mensajeError(err, t.errorGuardar));
    } finally {
      setGuardandoProveedor(false);
    }
  };

  const validarCompra = () => {
    if (!form.insumo_id) return t.errorInsumo;
    const cantidad = String(form.cantidad_envases).trim();
    if (form.presentacion === 'kg') {
      if (!/^\d{1,7}(\.\d{1,3})?$/.test(cantidad) || Number(cantidad) <= 0) return t.errorCantidad;
    } else if (!/^\d{1,7}$/.test(cantidad) || Number(cantidad) <= 0) {
      return t.errorCantidad;
    }
    if (!esPresentacionBase) {
      const contenido = String(form.contenido_por_envase).trim();
      if (!/^\d{1,7}(\.\d{1,3})?$/.test(contenido) || Number(contenido) <= 0) return t.errorCantidad;
    }
    const costo = String(form.costo_total).trim();
    if (!/^\d{1,8}(\.\d{1,2})?$/.test(costo)) return t.errorCosto;
    return '';
  };

  const guardarCompra = async (event) => {
    event.preventDefault();
    const validacion = validarCompra();
    if (validacion) {
      setErrorModal(validacion);
      return;
    }
    setOcupado(true);
    setErrorModal('');
    setError('');
    setAviso('');
    try {
      await apiFetch(`${base}/compras`, {
        method: 'POST',
        body: {
          fecha: form.fecha,
          proveedor_id: form.proveedor_id ? Number(form.proveedor_id) : null,
          insumo_id: Number(form.insumo_id),
          presentacion: form.presentacion,
          cantidad_envases: String(form.cantidad_envases).trim(),
          contenido_por_envase: esPresentacionBase ? null : String(form.contenido_por_envase).trim(),
          costo_total: String(form.costo_total).trim(),
        },
      });
      setModalCompra(false);
      setAviso(t.guardada);
      await cargar();
    } catch (err) {
      setErrorModal(mensajeError(err, t.errorGuardar));
    } finally {
      setOcupado(false);
    }
  };

  const confirmarAnular = async () => {
    if (!modalAnular) return;
    setOcupado(true);
    setErrorModal('');
    try {
      await apiFetch(`${base}/compras/${modalAnular.id}/anular`, { method: 'PATCH' });
      setModalAnular(null);
      setAviso(t.anulada);
      await cargar();
    } catch (err) {
      setErrorModal(mensajeError(err, t.errorAnular));
    } finally {
      setOcupado(false);
    }
  };

  const cantidadPreview = Number(form.cantidad_envases);
  const contenidoPreview = esPresentacionBase ? 1 : Number(form.contenido_por_envase);
  const basePreview = Number.isFinite(cantidadPreview) && Number.isFinite(contenidoPreview)
    ? cantidadPreview * contenidoPreview
    : 0;
  const costoPreview = Number(form.costo_total);
  const costoUnitarioPreview = basePreview > 0 && Number.isFinite(costoPreview) ? costoPreview / basePreview : null;
  const hayCambios = JSON.stringify(form) !== JSON.stringify(formInicial)
    || (mostrandoProveedor && JSON.stringify(proveedorRapido) !== JSON.stringify(proveedorVacio()));

  return (
    <PanelLayout negocioNombre={negocioNombre}>
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-sm font-semibold text-hoja">{t.editando}: {negocioNombre || '—'}</p>
          <h1 className="font-display mt-1 text-3xl font-extrabold sm:text-4xl">{t.titulo}</h1>
          {!puedeOperar && <p className="mt-2 text-sm text-texto-suave">{t.soloLectura}</p>}
        </div>
        {puedeOperar && (
          <button
            type="button"
            onClick={abrirCompra}
            className="inline-flex min-h-12 items-center justify-center rounded-full bg-tinta px-5 text-base font-semibold text-papel"
          >
            {t.nueva}
          </button>
        )}
      </div>

      {error && <p role="alert" className="mt-5 rounded-xl border border-error bg-error-fondo px-4 py-3 text-base text-error">{error}</p>}
      {aviso && <p role="status" className="mt-5 rounded-xl border border-hoja/30 bg-hoja/10 px-4 py-3 text-base text-hoja">{aviso}</p>}

      <section className="mt-6">
        {cargando ? (
          <p className="text-texto-suave">{textos.panel.cargando}</p>
        ) : compras.length === 0 ? (
          <p className="rounded-2xl border border-dashed border-tinta/20 bg-superficie p-6 text-center text-texto-suave">{t.sinCompras}</p>
        ) : (
          <ul className="space-y-2">
            {compras.map((compra) => {
              const anulada = compra.estado === 'anulada';
              return (
                <li key={compra.id} className={`rounded-2xl border border-tinta/15 bg-superficie p-3 sm:p-4 ${anulada ? 'opacity-70' : ''}`}>
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <h2 className="text-base font-bold sm:text-lg">{compra.insumo}</h2>
                        <span className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold ${anulada ? 'bg-cartel/10 text-cartel' : 'bg-hoja/10 text-hoja'}`}>
                          {anulada ? t.estadoAnulada : t.estadoConfirmada}
                        </span>
                      </div>
                      <p className="mt-1 text-sm text-texto-suave">
                        {formatearFecha(compra.fecha)} · {compra.proveedor_nombre || t.sinProveedor}
                      </p>
                      <p className="mt-1 text-sm text-texto-suave">{detalleCantidad(compra)}</p>
                      <p className="mt-1 text-base font-bold text-tinta">
                        {formatearPrecio(compra.costo_total)}
                        <span className="ml-2 text-sm font-semibold text-texto-suave">
                          ({formatearPrecio(compra.costo_unitario_base)} / {compra.unidad_base === 'kg' ? t.kg : t.unidad})
                        </span>
                      </p>
                      {compra.observaciones && <p className="mt-1 text-xs text-texto-suave">{compra.observaciones}</p>}
                    </div>
                    {puedeOperar && !anulada && (
                      <button
                        type="button"
                        onClick={() => { setModalAnular(compra); setErrorModal(''); }}
                        className="inline-flex min-h-10 shrink-0 items-center justify-center rounded-full border border-cartel/40 px-3 text-sm font-semibold text-cartel"
                      >
                        {t.anular}
                      </button>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      {modalCompra && (
        <Modal
          titulo={t.nueva}
          onClose={cerrarCompra}
          hayCambios={hayCambios}
          ocupado={ocupado}
          footer={(
            <button
              type="submit"
              form="form-compra"
              disabled={ocupado}
              className="inline-flex min-h-12 w-full items-center justify-center rounded-full bg-cartel px-6 text-base font-semibold text-white disabled:opacity-60"
            >
              {ocupado ? t.guardando : t.guardar}
            </button>
          )}
        >
          <form id="form-compra" onSubmit={guardarCompra} className="space-y-4">
            <div className="space-y-2">
              <label htmlFor="compra-fecha" className="block text-sm font-semibold">{t.fecha}</label>
              <input id="compra-fecha" type="date" required value={form.fecha}
                onChange={(e) => setForm({ ...form, fecha: e.target.value })}
                className="min-h-12 w-full rounded-xl border border-borde bg-papel px-4 text-base outline-none focus:border-cartel" />
            </div>

            <div className="space-y-2">
              <label htmlFor="compra-proveedor" className="block text-sm font-semibold">{t.proveedor}</label>
              <select id="compra-proveedor" value={form.proveedor_id}
                onChange={(e) => setForm({ ...form, proveedor_id: e.target.value })}
                className="min-h-12 w-full rounded-xl border border-borde bg-papel px-3 text-base outline-none focus:border-cartel">
                <option value="">{t.sinProveedor}</option>
                {proveedores.map((p) => (
                  <option key={p.id} value={p.id}>{p.nombre}{p.telefono ? ` · ${p.telefono}` : ''}</option>
                ))}
              </select>
              <button type="button" onClick={() => { setMostrandoProveedor((v) => !v); setErrorProveedor(''); }}
                className="min-h-10 rounded-full border border-tinta/20 px-4 text-sm font-semibold text-tinta">
                {mostrandoProveedor ? t.cerrarProveedorRapido : t.nuevoProveedorRapido}
              </button>
              {mostrandoProveedor && (
                <div className="mt-2 space-y-3 rounded-2xl border border-tinta/10 bg-papel p-3">
                  <div className="space-y-1">
                    <label className="block text-xs font-semibold text-texto-suave" htmlFor="prov-rapido-nombre">{t.proveedorNombre}</label>
                    <input id="prov-rapido-nombre" value={proveedorRapido.nombre}
                      onChange={(e) => setProveedorRapido({ ...proveedorRapido, nombre: e.target.value })}
                      className="min-h-11 w-full rounded-xl border border-borde bg-superficie px-3 text-base outline-none focus:border-cartel" />
                  </div>
                  <div className="space-y-1">
                    <label className="block text-xs font-semibold text-texto-suave" htmlFor="prov-rapido-telefono">{t.proveedorTelefono}</label>
                    <input id="prov-rapido-telefono" inputMode="tel" value={proveedorRapido.telefono}
                      onChange={(e) => setProveedorRapido({ ...proveedorRapido, telefono: e.target.value })}
                      className="min-h-11 w-full rounded-xl border border-borde bg-superficie px-3 text-base outline-none focus:border-cartel" />
                  </div>
                  <div className="space-y-1">
                    <label className="block text-xs font-semibold text-texto-suave" htmlFor="prov-rapido-obs">{t.proveedorObservaciones}</label>
                    <textarea id="prov-rapido-obs" rows={2} value={proveedorRapido.observaciones}
                      onChange={(e) => setProveedorRapido({ ...proveedorRapido, observaciones: e.target.value })}
                      className="w-full rounded-xl border border-borde bg-superficie px-3 py-2 text-base outline-none focus:border-cartel" />
                  </div>
                  {errorProveedor && <p role="alert" className="rounded-xl border border-error bg-error-fondo px-3 py-2 text-sm text-error">{errorProveedor}</p>}
                  <button type="button" onClick={guardarProveedorRapido} disabled={guardandoProveedor}
                    className="inline-flex min-h-11 items-center justify-center rounded-full bg-tinta px-5 text-sm font-semibold text-papel disabled:opacity-60">
                    {guardandoProveedor ? t.guardandoProveedor : t.guardarProveedor}
                  </button>
                </div>
              )}
            </div>

            <div className="space-y-2">
              <label htmlFor="compra-insumo" className="block text-sm font-semibold">{t.insumo}</label>
              <select id="compra-insumo" required value={form.insumo_id}
                onChange={(e) => cambiarInsumo(e.target.value)}
                className="min-h-12 w-full rounded-xl border border-borde bg-papel px-3 text-base outline-none focus:border-cartel">
                <option value="">—</option>
                {insumos.map((i) => (
                  <option key={i.id} value={i.id}>{i.nombre} ({unidadBaseInsumo(i.unidad)})</option>
                ))}
              </select>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <label htmlFor="compra-presentacion" className="block text-sm font-semibold">{t.presentacion}</label>
                <select id="compra-presentacion" value={form.presentacion} disabled={!insumoSeleccionado}
                  onChange={(e) => setForm({ ...form, presentacion: e.target.value, contenido_por_envase: '' })}
                  className="min-h-12 w-full rounded-xl border border-borde bg-papel px-3 text-base outline-none focus:border-cartel disabled:opacity-60">
                  {presentaciones.map((p) => (
                    <option key={p} value={p}>{etiquetaPresentacion(p)}</option>
                  ))}
                </select>
              </div>
              <div className="space-y-2">
                <label htmlFor="compra-cantidad" className="block text-sm font-semibold">
                  {form.presentacion === 'kg' ? t.cantidadKg
                    : form.presentacion === 'caja' ? t.cantidadCajas
                      : form.presentacion === 'maple' ? t.cantidadMaples
                        : t.cantidadUnidades}
                </label>
                <input id="compra-cantidad" required
                  inputMode={form.presentacion === 'kg' ? 'decimal' : 'numeric'}
                  value={form.cantidad_envases}
                  onChange={(e) => setForm({ ...form, cantidad_envases: e.target.value })}
                  className="min-h-12 w-full rounded-xl border border-borde bg-papel px-4 text-base outline-none focus:border-cartel" />
              </div>
            </div>

            {!esPresentacionBase && (
              <div className="space-y-2">
                <label htmlFor="compra-contenido" className="block text-sm font-semibold">
                  {t.contenido} ({form.presentacion === 'caja' ? t.kg : t.unidad})
                </label>
                <input id="compra-contenido" required inputMode="decimal" value={form.contenido_por_envase}
                  onChange={(e) => setForm({ ...form, contenido_por_envase: e.target.value })}
                  className="min-h-12 w-full rounded-xl border border-borde bg-papel px-4 text-base outline-none focus:border-cartel" />
              </div>
            )}

            <div className="space-y-2">
              <label htmlFor="compra-costo" className="block text-sm font-semibold">{t.costoTotal}</label>
              <input id="compra-costo" required inputMode="decimal" value={form.costo_total}
                onChange={(e) => setForm({ ...form, costo_total: e.target.value })}
                className="min-h-12 w-full rounded-xl border border-borde bg-papel px-4 text-base outline-none focus:border-cartel" />
            </div>

            {insumoSeleccionado && basePreview > 0 && (
              <div className="rounded-xl border border-tinta/10 bg-papel px-4 py-3 text-sm text-texto-suave">
                <p className="font-semibold text-tinta">
                  {t.totalBase}: {formatearCantidad(basePreview, unidadBase)}
                </p>
                {costoUnitarioPreview !== null && (
                  <p>{t.costoPorUnidad}: {formatearPrecio(costoUnitarioPreview)} / {unidadBase}</p>
                )}
              </div>
            )}

            {errorModal && <p role="alert" className="rounded-xl border border-error bg-error-fondo px-4 py-3 text-sm text-error">{errorModal}</p>}
          </form>
        </Modal>
      )}

      {modalAnular && (
        <Modal
          titulo={t.modalAnular}
          onClose={() => { setModalAnular(null); setErrorModal(''); }}
          ocupado={ocupado}
          footer={(
            <button
              type="button"
              onClick={confirmarAnular}
              disabled={ocupado}
              className="inline-flex min-h-12 w-full items-center justify-center rounded-full bg-cartel px-6 text-base font-semibold text-white disabled:opacity-60"
            >
              {ocupado ? t.anulando : t.confirmarAnularBoton}
            </button>
          )}
        >
          <p className="text-base">{t.confirmarAnular}</p>
          <p className="mt-2 font-semibold text-tinta">{modalAnular.insumo} · {formatearPrecio(modalAnular.costo_total)}</p>
          {errorModal && <p role="alert" className="mt-4 rounded-xl border border-error bg-error-fondo px-4 py-3 text-sm text-error">{errorModal}</p>}
        </Modal>
      )}
    </PanelLayout>
  );
}
