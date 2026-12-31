import { useCallback, useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { apiFetch, ApiError } from '../api.js';
import { useAuth } from '../auth/AuthContext.jsx';
import PanelLayout from './PanelLayout.jsx';
import Modal from './Modal.jsx';
import { SITE } from '../config.js';
import { formatearCantidad, formatearFechaHora, formatearPrecio } from '../format.js';

const { textos } = SITE;
const t = textos.clientes;
const tv = textos.ventas;

const CLIENTE_VACIO = { nombre: '', alias: '', telefono: '', direccion: '' };

function mensajeError(error, fallback) {
  if (error instanceof ApiError && error.status === 0) return textos.login.errorServidor;
  if (error instanceof ApiError && error.message) return error.message;
  return fallback;
}

export default function ClientesNegocio({ superadminMode = false }) {
  const { usuario } = useAuth();
  const parametros = useParams();
  const negocioId = superadminMode ? Number(parametros.id) : usuario.negocio_id;
  const base = superadminMode ? `/api/negocios/${negocioId}` : '/api';
  const puedeOperar = !superadminMode && (usuario.rol === 'dueno' || usuario.rol === 'empleado');

  const [negocioNombre, setNegocioNombre] = useState(usuario.negocio_nombre || '');
  const [clientes, setClientes] = useState([]);
  const [busqueda, setBusqueda] = useState('');
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState('');
  const [aviso, setAviso] = useState('');

  const [modalCliente, setModalCliente] = useState(false);
  const [editando, setEditando] = useState(null);
  const [form, setForm] = useState(CLIENTE_VACIO);
  const [formInicial, setFormInicial] = useState(CLIENTE_VACIO);
  const [errorModal, setErrorModal] = useState('');
  const [ocupado, setOcupado] = useState(false);

  const [clienteHistorial, setClienteHistorial] = useState(null);
  const [historial, setHistorial] = useState([]);
  const [cargandoHistorial, setCargandoHistorial] = useState(false);
  const [errorHistorial, setErrorHistorial] = useState('');

  const cargar = useCallback(async (texto) => {
    setError('');
    try {
      const pedidos = [apiFetch(`${base}/clientes?q=${encodeURIComponent(texto)}`)];
      if (superadminMode) pedidos.push(apiFetch(`/api/negocios/${negocioId}`));
      const [lista, negocio] = await Promise.all(pedidos);
      setClientes(Array.isArray(lista) ? lista : []);
      if (superadminMode && negocio) setNegocioNombre(negocio.nombre);
    } catch (err) {
      setError(mensajeError(err, t.errorCarga));
    } finally {
      setCargando(false);
    }
  }, [base, negocioId, superadminMode]);

  useEffect(() => {
    const timer = setTimeout(() => { cargar(busqueda); }, 250);
    return () => clearTimeout(timer);
  }, [busqueda, cargar]);

  const abrirNuevo = () => {
    const inicial = { ...CLIENTE_VACIO };
    setEditando(null);
    setForm(inicial);
    setFormInicial(inicial);
    setErrorModal('');
    setAviso('');
    setModalCliente(true);
  };

  const abrirEdicion = (cliente) => {
    const inicial = {
      nombre: cliente.nombre ?? '',
      alias: cliente.alias ?? '',
      telefono: cliente.telefono ?? '',
      direccion: cliente.direccion ?? '',
    };
    setEditando(cliente);
    setForm(inicial);
    setFormInicial(inicial);
    setErrorModal('');
    setAviso('');
    setModalCliente(true);
  };

  const cerrarModal = () => {
    setModalCliente(false);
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
      alias: form.alias.trim() || null,
      telefono: form.telefono.trim() || null,
      direccion: form.direccion.trim() || null,
    };
    try {
      if (editando) {
        await apiFetch(`${base}/clientes/${editando.id}`, { method: 'PATCH', body });
      } else {
        await apiFetch(`${base}/clientes`, { method: 'POST', body });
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

  const abrirHistorial = async (cliente) => {
    setClienteHistorial(cliente);
    setHistorial([]);
    setErrorHistorial('');
    setCargandoHistorial(true);
    try {
      const data = await apiFetch(`${base}/clientes/${cliente.id}/ventas`);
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
          <button
            type="button"
            onClick={abrirNuevo}
            className="inline-flex min-h-12 items-center justify-center rounded-full bg-tinta px-5 text-base font-semibold text-papel"
          >
            {t.nuevo}
          </button>
        )}
      </div>

      {error && <p role="alert" className="mt-5 rounded-xl border border-error bg-error-fondo px-4 py-3 text-base text-error">{error}</p>}
      {aviso && <p role="status" className="mt-5 rounded-xl border border-hoja/30 bg-hoja/10 px-4 py-3 text-base text-hoja">{aviso}</p>}

      <div className="mt-6">
        <label className="sr-only" htmlFor="buscar-clientes">{t.buscador}</label>
        <input
          id="buscar-clientes"
          type="search"
          value={busqueda}
          onChange={(event) => setBusqueda(event.target.value)}
          placeholder={t.buscador}
          className="min-h-12 w-full rounded-xl border border-borde bg-superficie px-4 text-base outline-none focus:border-cartel"
        />
      </div>

      <section className="mt-4">
        {cargando ? (
          <p className="text-texto-suave">{textos.panel.cargando}</p>
        ) : clientes.length === 0 ? (
          <p className="rounded-2xl border border-dashed border-tinta/20 bg-superficie p-6 text-center text-texto-suave">
            {busqueda.trim() ? t.sinResultados : t.sinClientes}
          </p>
        ) : (
          <ul className="space-y-2">
            {clientes.map((cliente) => (
              <li key={cliente.id} className="rounded-2xl border border-tinta/15 bg-superficie p-3 sm:p-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <h2 className="truncate text-base font-bold sm:text-lg">{cliente.nombre}</h2>
                    <p className="mt-1 text-sm text-texto-suave">
                      {cliente.alias ? `${cliente.alias} · ` : ''}{cliente.telefono || 'Sin teléfono'}
                    </p>
                    {cliente.direccion && <p className="text-sm text-texto-suave">{cliente.direccion}</p>}
                  </div>
                  <div className="flex shrink-0 flex-col gap-2 sm:flex-row">
                    <button
                      type="button"
                      onClick={() => abrirHistorial(cliente)}
                      className="inline-flex min-h-10 items-center justify-center rounded-full border border-tinta/20 px-3 text-sm font-semibold text-tinta"
                    >
                      {t.historial}
                    </button>
                    {puedeOperar && (
                      <button
                        type="button"
                        onClick={() => abrirEdicion(cliente)}
                        className="inline-flex min-h-10 items-center justify-center rounded-full bg-tinta px-3 text-sm font-semibold text-papel"
                      >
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

      {modalCliente && (
        <Modal
          titulo={editando ? t.editar : t.nuevo}
          onClose={cerrarModal}
          hayCambios={hayCambios}
          ocupado={ocupado}
          footer={(
            <button
              type="submit"
              form="form-cliente"
              disabled={ocupado}
              className="inline-flex min-h-12 w-full items-center justify-center rounded-full bg-cartel px-6 text-base font-semibold text-white disabled:opacity-60"
            >
              {ocupado ? t.guardando : (editando ? t.guardarCambios : t.guardar)}
            </button>
          )}
        >
          <form id="form-cliente" onSubmit={guardar} className="space-y-4">
            <div className="space-y-2">
              <label htmlFor="cliente-nombre" className="block text-sm font-semibold">{t.nombre}</label>
              <input id="cliente-nombre" required maxLength={150} value={form.nombre}
                onChange={(e) => setForm({ ...form, nombre: e.target.value })}
                className="min-h-12 w-full rounded-xl border border-borde bg-papel px-4 text-base outline-none focus:border-cartel" />
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <label htmlFor="cliente-alias" className="block text-sm font-semibold">{t.alias}</label>
                <input id="cliente-alias" maxLength={80} value={form.alias}
                  onChange={(e) => setForm({ ...form, alias: e.target.value })}
                  className="min-h-12 w-full rounded-xl border border-borde bg-papel px-4 text-base outline-none focus:border-cartel" />
              </div>
              <div className="space-y-2">
                <label htmlFor="cliente-telefono" className="block text-sm font-semibold">{t.telefono}</label>
                <input id="cliente-telefono" inputMode="tel" maxLength={40} value={form.telefono}
                  onChange={(e) => setForm({ ...form, telefono: e.target.value })}
                  className="min-h-12 w-full rounded-xl border border-borde bg-papel px-4 text-base outline-none focus:border-cartel" />
              </div>
            </div>
            <div className="space-y-2">
              <label htmlFor="cliente-direccion" className="block text-sm font-semibold">{t.direccion}</label>
              <input id="cliente-direccion" maxLength={255} value={form.direccion}
                onChange={(e) => setForm({ ...form, direccion: e.target.value })}
                className="min-h-12 w-full rounded-xl border border-borde bg-papel px-4 text-base outline-none focus:border-cartel" />
            </div>
            {errorModal && <p role="alert" className="rounded-xl border border-error bg-error-fondo px-4 py-3 text-sm text-error">{errorModal}</p>}
          </form>
        </Modal>
      )}

      {clienteHistorial && (
        <Modal
          titulo={`${t.historialTitulo} ${clienteHistorial.nombre}`}
          onClose={() => { setClienteHistorial(null); setErrorHistorial(''); }}
          footer={(
            <button
              type="button"
              onClick={() => { setClienteHistorial(null); setErrorHistorial(''); }}
              className="inline-flex min-h-12 w-full items-center justify-center rounded-full border border-tinta/20 px-6 text-base font-semibold text-tinta"
            >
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
              {historial.map((venta) => (
                <li key={venta.id} className="rounded-2xl border border-tinta/15 bg-papel p-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="font-semibold">
                        #{venta.numero_pedido} · {formatearFechaHora(venta.created_at)}
                      </p>
                      <p className="text-xs text-texto-suave">
                        {venta.estado === 'anulada' ? tv.estadoAnulada : tv.estadoConfirmada}
                        {' · '}
                        {venta.medio_pago === 'efectivo' ? tv.efectivo : venta.medio_pago === 'transferencia' ? tv.transferencia : tv.sinDefinir}
                      </p>
                      <ul className="mt-1 space-y-0.5 text-xs text-texto-suave">
                        {venta.items.map((item) => (
                          <li key={item.id}>
                            {item.tipo === 'promo'
                              ? `${Number(item.cantidad)} ${tv.promoTexto} · ${item.descripcion}`
                              : `${formatearCantidad(item.cantidad, item.unidad_venta)} · ${item.descripcion}`}
                          </li>
                        ))}
                      </ul>
                    </div>
                    <p className="shrink-0 font-bold text-tinta">{formatearPrecio(venta.total)}</p>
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
