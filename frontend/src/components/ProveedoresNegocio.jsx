import { useCallback, useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { apiFetch, ApiError } from '../api.js';
import { useAuth } from '../auth/AuthContext.jsx';
import PanelLayout from './PanelLayout.jsx';
import Modal from './Modal.jsx';
import { SITE } from '../config.js';
import { formatearCantidad, formatearFecha, formatearPrecio } from '../format.js';

const { textos } = SITE;
const t = textos.proveedores;
const tc = textos.compras;

const PROVEEDOR_VACIO = { nombre: '', telefono: '', observaciones: '' };

function mensajeError(error, fallback) {
  if (error instanceof ApiError && error.status === 0) return textos.login.errorServidor;
  if (error instanceof ApiError && error.message) return error.message;
  return fallback;
}

function detalleCantidad(compra) {
  const base = formatearCantidad(compra.cantidad, compra.unidad_base);
  if (compra.presentacion !== 'caja' && compra.presentacion !== 'maple') return base;
  const cantidadEnvases = Number(compra.cantidad_envases);
  const nombreEnvase = compra.presentacion === 'caja'
    ? (cantidadEnvases === 1 ? tc.caja : tc.cajas)
    : (cantidadEnvases === 1 ? tc.maple : tc.maples);
  return `${cantidadEnvases.toLocaleString('es-AR', { maximumFractionDigits: 3 })} ${nombreEnvase} × ${formatearCantidad(compra.contenido_por_envase, compra.unidad_base)} = ${base}`;
}

export default function ProveedoresNegocio({ superadminMode = false }) {
  const { usuario } = useAuth();
  const parametros = useParams();
  const negocioId = superadminMode ? Number(parametros.id) : usuario.negocio_id;
  const base = superadminMode ? `/api/negocios/${negocioId}` : '/api';
  const puedeOperar = !superadminMode && usuario.rol === 'dueno';

  const [negocioNombre, setNegocioNombre] = useState(usuario.negocio_nombre || '');
  const [proveedores, setProveedores] = useState([]);
  const [busqueda, setBusqueda] = useState('');
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState('');
  const [aviso, setAviso] = useState('');

  const [modalProveedor, setModalProveedor] = useState(false);
  const [editando, setEditando] = useState(null);
  const [form, setForm] = useState(PROVEEDOR_VACIO);
  const [formInicial, setFormInicial] = useState(PROVEEDOR_VACIO);
  const [errorModal, setErrorModal] = useState('');
  const [ocupado, setOcupado] = useState(false);

  const [proveedorHistorial, setProveedorHistorial] = useState(null);
  const [historial, setHistorial] = useState([]);
  const [cargandoHistorial, setCargandoHistorial] = useState(false);
  const [errorHistorial, setErrorHistorial] = useState('');

  const cargar = useCallback(async (texto) => {
    setError('');
    try {
      const pedidos = [apiFetch(`${base}/proveedores?q=${encodeURIComponent(texto)}`)];
      if (superadminMode) pedidos.push(apiFetch(`/api/negocios/${negocioId}`));
      const [lista, negocio] = await Promise.all(pedidos);
      setProveedores(Array.isArray(lista) ? lista : []);
      if (superadminMode && negocio) setNegocioNombre(negocio.nombre);
    } catch (err) {
      setError(mensajeError(err, t.errorCarga));
    } finally {
      setCargando(false);
    }
  }, [base, negocioId, superadminMode]);

  useEffect(() => {
    const timer = setTimeout(() => cargar(busqueda), 250);
    return () => clearTimeout(timer);
  }, [busqueda, cargar]);

  const abrirNuevo = () => {
    const inicial = { ...PROVEEDOR_VACIO };
    setEditando(null);
    setForm(inicial);
    setFormInicial(inicial);
    setErrorModal('');
    setAviso('');
    setModalProveedor(true);
  };

  const abrirEdicion = (proveedor) => {
    const inicial = {
      nombre: proveedor.nombre ?? '',
      telefono: proveedor.telefono ?? '',
      observaciones: proveedor.observaciones ?? '',
    };
    setEditando(proveedor);
    setForm(inicial);
    setFormInicial(inicial);
    setErrorModal('');
    setAviso('');
    setModalProveedor(true);
  };

  const cerrarModal = () => {
    setModalProveedor(false);
    setEditando(null);
    setErrorModal('');
  };

  const guardar = async (event) => {
    event.preventDefault();
    setOcupado(true);
    setErrorModal('');
    setError('');
    setAviso('');
    const body = {
      nombre: form.nombre.trim(),
      telefono: form.telefono.trim() || null,
      observaciones: form.observaciones.trim() || null,
    };
    try {
      if (editando) {
        await apiFetch(`${base}/proveedores/${editando.id}`, { method: 'PATCH', body });
      } else {
        await apiFetch(`${base}/proveedores`, { method: 'POST', body });
      }
      cerrarModal();
      setAviso(t.guardado);
      await cargar(busqueda);
    } catch (err) {
      setErrorModal(mensajeError(err, t.errorGuardar));
    } finally {
      setOcupado(false);
    }
  };

  const abrirHistorial = async (proveedor) => {
    setProveedorHistorial(proveedor);
    setHistorial([]);
    setErrorHistorial('');
    setCargandoHistorial(true);
    try {
      const data = await apiFetch(`${base}/proveedores/${proveedor.id}/compras`);
      setHistorial(Array.isArray(data) ? data : []);
    } catch (err) {
      setErrorHistorial(mensajeError(err, t.errorHistorial));
    } finally {
      setCargandoHistorial(false);
    }
  };

  const hayCambios = JSON.stringify(form) !== JSON.stringify(formInicial);

  return (
    <PanelLayout negocioNombre={negocioNombre}>
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-sm font-semibold text-hoja">{t.editando}: {negocioNombre || '—'}</p>
          <h1 className="font-display mt-1 text-3xl font-extrabold sm:text-4xl">{t.titulo}</h1>
          {!puedeOperar && <p className="mt-2 text-sm text-texto-suave">{t.soloLectura}</p>}
        </div>
        {puedeOperar && (
          <button type="button" onClick={abrirNuevo}
            className="inline-flex min-h-12 items-center justify-center rounded-full bg-tinta px-5 text-base font-semibold text-papel">
            {t.nuevo}
          </button>
        )}
      </div>

      {error && <p role="alert" className="mt-5 rounded-xl border border-error bg-error-fondo px-4 py-3 text-base text-error">{error}</p>}
      {aviso && <p role="status" className="mt-5 rounded-xl border border-hoja/30 bg-hoja/10 px-4 py-3 text-base text-hoja">{aviso}</p>}

      <div className="mt-6">
        <label className="sr-only" htmlFor="buscar-proveedores">{t.buscador}</label>
        <input id="buscar-proveedores" type="search" value={busqueda}
          onChange={(event) => setBusqueda(event.target.value)} placeholder={t.buscador}
          className="min-h-12 w-full rounded-xl border border-borde bg-superficie px-4 text-base outline-none focus:border-cartel" />
      </div>

      <section className="mt-4">
        {cargando ? (
          <p className="text-texto-suave">{textos.panel.cargando}</p>
        ) : proveedores.length === 0 ? (
          <p className="rounded-2xl border border-dashed border-tinta/20 bg-superficie p-6 text-center text-texto-suave">
            {busqueda.trim() ? t.sinResultados : t.sinProveedores}
          </p>
        ) : (
          <ul className="space-y-2">
            {proveedores.map((proveedor) => (
              <li key={proveedor.id} className="rounded-2xl border border-tinta/15 bg-superficie p-3 sm:p-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <h2 className="truncate text-base font-bold sm:text-lg">{proveedor.nombre}</h2>
                    <p className="mt-1 text-sm text-texto-suave">{proveedor.telefono || 'Sin teléfono'}</p>
                    {proveedor.observaciones && <p className="text-sm text-texto-suave">{proveedor.observaciones}</p>}
                  </div>
                  <div className="flex shrink-0 flex-col gap-2 sm:flex-row">
                    <button type="button" onClick={() => abrirHistorial(proveedor)}
                      className="inline-flex min-h-10 items-center justify-center rounded-full border border-tinta/20 px-3 text-sm font-semibold text-tinta">
                      {t.historial}
                    </button>
                    {puedeOperar && (
                      <button type="button" onClick={() => abrirEdicion(proveedor)}
                        className="inline-flex min-h-10 items-center justify-center rounded-full bg-tinta px-3 text-sm font-semibold text-papel">
                        {t.editar}
                      </button>
                    )}
                  </div>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      {modalProveedor && (
        <Modal
          titulo={editando ? t.editar : t.nuevo}
          onClose={cerrarModal}
          hayCambios={hayCambios}
          ocupado={ocupado}
          footer={(
            <button type="submit" form="form-proveedor" disabled={ocupado}
              className="inline-flex min-h-12 w-full items-center justify-center rounded-full bg-cartel px-6 text-base font-semibold text-white disabled:opacity-60">
              {ocupado ? t.guardando : (editando ? t.guardarCambios : t.guardar)}
            </button>
          )}
        >
          <form id="form-proveedor" onSubmit={guardar} className="space-y-4">
            <div className="space-y-2">
              <label htmlFor="proveedor-nombre" className="block text-sm font-semibold">{t.nombre}</label>
              <input id="proveedor-nombre" required maxLength={120} value={form.nombre}
                onChange={(e) => setForm({ ...form, nombre: e.target.value })}
                className="min-h-12 w-full rounded-xl border border-borde bg-papel px-4 text-base outline-none focus:border-cartel" />
            </div>
            <div className="space-y-2">
              <label htmlFor="proveedor-telefono" className="block text-sm font-semibold">{t.telefono}</label>
              <input id="proveedor-telefono" inputMode="tel" maxLength={40} value={form.telefono}
                onChange={(e) => setForm({ ...form, telefono: e.target.value })}
                className="min-h-12 w-full rounded-xl border border-borde bg-papel px-4 text-base outline-none focus:border-cartel" />
            </div>
            <div className="space-y-2">
              <label htmlFor="proveedor-observaciones" className="block text-sm font-semibold">{t.observaciones}</label>
              <textarea id="proveedor-observaciones" rows={3} maxLength={1000} value={form.observaciones}
                onChange={(e) => setForm({ ...form, observaciones: e.target.value })}
                className="w-full rounded-xl border border-borde bg-papel px-4 py-3 text-base outline-none focus:border-cartel" />
            </div>
            {errorModal && <p role="alert" className="rounded-xl border border-error bg-error-fondo px-4 py-3 text-sm text-error">{errorModal}</p>}
          </form>
        </Modal>
      )}

      {proveedorHistorial && (
        <Modal
          titulo={`${t.historialTitulo} ${proveedorHistorial.nombre}`}
          onClose={() => { setProveedorHistorial(null); setErrorHistorial(''); }}
          footer={(
            <button type="button"
              onClick={() => { setProveedorHistorial(null); setErrorHistorial(''); }}
              className="inline-flex min-h-12 w-full items-center justify-center rounded-full border border-tinta/20 px-6 text-base font-semibold text-tinta">
              {t.cerrar}
            </button>
          )}
        >
          {errorHistorial && <p role="alert" className="rounded-xl border border-error bg-error-fondo px-4 py-3 text-sm text-error">{errorHistorial}</p>}
          {cargandoHistorial ? (
            <p className="text-texto-suave">{textos.panel.cargando}</p>
          ) : historial.length === 0 ? (
            <p className="text-texto-suave">{t.sinCompras}</p>
          ) : (
            <ul className="space-y-2">
              {historial.map((compra) => (
                <li key={compra.id} className="rounded-2xl border border-tinta/15 bg-papel p-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="font-semibold">{compra.insumo} · {formatearFecha(compra.fecha)}</p>
                      <p className="text-xs text-texto-suave">{detalleCantidad(compra)}</p>
                      <p className="text-xs text-texto-suave">
                        {compra.estado === 'anulada' ? tc.estadoAnulada : tc.estadoConfirmada}
                        {' · '}
                        {formatearPrecio(compra.costo_unitario_base)} / {compra.unidad_base === 'kg' ? tc.kg : tc.unidad}
                      </p>
                    </div>
                    <p className="shrink-0 font-bold text-tinta">{formatearPrecio(compra.costo_total)}</p>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Modal>
      )}
    </PanelLayout>
  );
}
