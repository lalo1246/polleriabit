import { useCallback, useEffect, useMemo, useState } from 'react';
import { useParams } from 'react-router-dom';
import { apiFetch, ApiError } from '../api.js';
import { useAuth } from '../auth/AuthContext.jsx';
import PanelLayout from './PanelLayout.jsx';
import Modal from './Modal.jsx';
import { SITE } from '../config.js';
import { formatearCantidad, formatearFechaHora, formatearPrecio, hoyArgentina } from '../format.js';

const { textos } = SITE;
const t = textos.ventas;

function itemVacio() {
  return { tipoValor: '', cantidad: '' };
}

function ventaVacia() {
  return { cliente_id: '', medio_pago: 'sin_definir', items: [itemVacio()] };
}

function clienteVacio() {
  return { nombre: '', alias: '', telefono: '', direccion: '' };
}

function mensajeError(error, fallback) {
  if (error instanceof ApiError && error.status === 0) return textos.login.errorServidor;
  if (error instanceof ApiError && error.message) return error.message;
  return fallback;
}

function etiquetaMedio(medio) {
  if (medio === 'efectivo') return t.efectivo;
  if (medio === 'transferencia') return t.transferencia;
  return t.sinDefinir;
}

export default function VentasNegocio({ superadminMode = false }) {
  const { usuario } = useAuth();
  const parametros = useParams();
  const negocioId = superadminMode ? Number(parametros.id) : usuario.negocio_id;
  const base = superadminMode ? `/api/negocios/${negocioId}` : '/api';
  const puedeOperar = !superadminMode && (usuario.rol === 'dueno' || usuario.rol === 'empleado');

  const [negocioNombre, setNegocioNombre] = useState(usuario.negocio_nombre || '');
  const [fecha, setFecha] = useState(hoyArgentina);
  const [datos, setDatos] = useState({
    fecha: hoyArgentina(),
    resumen: { total_vendido: '0.00', total_pendiente: '0.00' },
    ventas: [],
  });
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState('');
  const [aviso, setAviso] = useState('');
  const [occupado, setOccupado] = useState(false);

  const [modalVenta, setModalVenta] = useState(false);
  const [formVenta, setFormVenta] = useState(ventaVacia());
  const [formVentaInicial, setFormVentaInicial] = useState(ventaVacia());
  const [errorModal, setErrorModal] = useState('');
  const [productos, setProductos] = useState([]);
  const [promos, setPromos] = useState([]);
  const [clientes, setClientes] = useState([]);
  const [cargandoCatalogos, setCargandoCatalogos] = useState(false);
  const [busquedaCliente, setBusquedaCliente] = useState('');
  const [mostrandoClienteRapido, setMostrandoClienteRapido] = useState(false);
  const [clienteRapido, setClienteRapido] = useState(clienteVacio());
  const [guardandoCliente, setGuardandoCliente] = useState(false);
  const [errorCliente, setErrorCliente] = useState('');

  const [modalCobro, setModalCobro] = useState(null);
  const [medioCobro, setMedioCobro] = useState('efectivo');
  const [modalAnular, setModalAnular] = useState(null);

  const cargar = useCallback(async (dia) => {
    setError('');
    try {
      const pedidos = [apiFetch(`${base}/ventas?fecha=${encodeURIComponent(dia)}`)];
      if (superadminMode) pedidos.push(apiFetch(`/api/negocios/${negocioId}`));
      const [data, negocio] = await Promise.all(pedidos);
      setDatos(data ?? {
        fecha: dia,
        resumen: { total_vendido: '0.00', total_pendiente: '0.00' },
        ventas: [],
      });
      if (superadminMode && negocio) setNegocioNombre(negocio.nombre);
    } catch (err) {
      setError(mensajeError(err, t.errorCarga));
    } finally {
      setCargando(false);
    }
  }, [base, negocioId, superadminMode]);

  useEffect(() => {
    cargar(fecha);
  }, [cargar, fecha]);

  const cargarCatalogos = async () => {
    setCargandoCatalogos(true);
    setErrorModal('');
    try {
      const [listaProductos, listaPromos, listaClientes] = await Promise.all([
        apiFetch(`${base}/productos`),
        apiFetch(`${base}/promos`),
        apiFetch(`${base}/clientes`),
      ]);
      setProductos(Array.isArray(listaProductos) ? listaProductos : []);
      setPromos(Array.isArray(listaPromos) ? listaPromos : []);
      setClientes(Array.isArray(listaClientes) ? listaClientes : []);
    } catch (err) {
      setErrorModal(mensajeError(err, t.errorCarga));
    } finally {
      setCargandoCatalogos(false);
    }
  };

  const productosVendibles = useMemo(
    () => productos.filter((p) => Number(p.activo) === 1 && p.precio !== null && p.precio !== undefined),
    [productos]
  );
  const promosVendibles = useMemo(() => promos.filter((p) => Number(p.activo) === 1), [promos]);

  const clientesFiltrados = useMemo(() => {
    const term = busquedaCliente.trim().toLowerCase();
    const filtrados = !term
      ? clientes
      : clientes.filter((c) => [c.nombre, c.alias, c.telefono]
        .some((valor) => String(valor ?? '').toLowerCase().includes(term)));
    const seleccionado = formVenta.cliente_id
      ? clientes.find((c) => String(c.id) === String(formVenta.cliente_id))
      : null;
    if (seleccionado && !filtrados.some((c) => c.id === seleccionado.id)) {
      return [seleccionado, ...filtrados];
    }
    return filtrados;
  }, [clientes, busquedaCliente, formVenta.cliente_id]);

  const abrirNueva = async () => {
    const inicial = ventaVacia();
    setFormVenta(inicial);
    setFormVentaInicial(inicial);
    setErrorModal('');
    setBusquedaCliente('');
    setMostrandoClienteRapido(false);
    setClienteRapido(clienteVacio());
    setErrorCliente('');
    setAviso('');
    setModalVenta(true);
    await cargarCatalogos();
  };

  const cerrarVentaModal = () => {
    setModalVenta(false);
    setErrorModal('');
    setErrorCliente('');
  };

  const actualizarItem = (indice, campo, valor) => {
    setFormVenta((actual) => ({
      ...actual,
      items: actual.items.map((item, i) => (i === indice ? { ...item, [campo]: valor } : item)),
    }));
  };

  const agregarFila = () => {
    setFormVenta((actual) => ({ ...actual, items: [...actual.items, itemVacio()] }));
  };

  const quitarFila = (indice) => {
    setFormVenta((actual) => ({ ...actual, items: actual.items.filter((_, i) => i !== indice) }));
  };

  const guardarClienteRapido = async () => {
    if (!clienteRapido.nombre.trim()) {
      setErrorCliente('Ingresá el nombre del cliente.');
      return;
    }
    setGuardandoCliente(true);
    setErrorCliente('');
    try {
      const creado = await apiFetch(`${base}/clientes`, {
        method: 'POST',
        body: {
          nombre: clienteRapido.nombre.trim(),
          alias: clienteRapido.alias.trim() || null,
          telefono: clienteRapido.telefono.trim() || null,
          direccion: clienteRapido.direccion.trim() || null,
        },
      });
      setClientes((actual) => [...actual, creado]);
      setFormVenta((actual) => ({ ...actual, cliente_id: String(creado.id) }));
      setClienteRapido(clienteVacio());
      setMostrandoClienteRapido(false);
    } catch (err) {
      setErrorCliente(mensajeError(err, textos.clientes.errorGuardar));
    } finally {
      setGuardandoCliente(false);
    }
  };

  const validarVenta = () => {
    const filas = formVenta.items.filter((item) => item.tipoValor !== '' || String(item.cantidad).trim() !== '');
    if (!filas.length) return t.errorVentaVacia;
    for (const fila of filas) {
      if (!fila.tipoValor) return t.errorItem;
      const [tipo, id] = fila.tipoValor.split(':');
      const cantidad = String(fila.cantidad).trim();
      if (tipo === 'producto') {
        const producto = productos.find((p) => String(p.id) === id);
        if (!producto) return t.errorItem;
        if (producto.unidad_venta === 'unidad') {
          if (!/^\d+$/.test(cantidad) || Number(cantidad) <= 0) return t.errorCantidad;
        } else if (!/^\d{1,7}(\.\d{1,3})?$/.test(cantidad) || Number(cantidad) <= 0) {
          return t.errorCantidad;
        }
      } else if (tipo === 'promo') {
        if (!/^\d+$/.test(cantidad) || Number(cantidad) <= 0) return t.errorCantidad;
      } else {
        return t.errorItem;
      }
    }
    return '';
  };

  const guardarVenta = async (event) => {
    event.preventDefault();
    const validacion = validarVenta();
    if (validacion) {
      setErrorModal(validacion);
      return;
    }
    const items = formVenta.items
      .filter((item) => item.tipoValor !== '' || String(item.cantidad).trim() !== '')
      .map((item) => {
        const [tipo, id] = item.tipoValor.split(':');
        const cantidad = String(item.cantidad).trim();
        return tipo === 'producto'
          ? { tipo: 'producto', producto_id: Number(id), cantidad }
          : { tipo: 'promo', promo_id: Number(id), cantidad };
      });
    setOccupado(true);
    setErrorModal('');
    setError('');
    setAviso('');
    try {
      await apiFetch(`${base}/ventas`, {
        method: 'POST',
        body: {
          cliente_id: formVenta.cliente_id ? Number(formVenta.cliente_id) : null,
          medio_pago: formVenta.medio_pago,
          items,
        },
      });
      setModalVenta(false);
      setAviso(t.creada);
      const hoy = hoyArgentina();
      setFecha(hoy);
      await cargar(hoy);
    } catch (err) {
      setErrorModal(mensajeError(err, t.errorGuardar));
    } finally {
      setOccupado(false);
    }
  };

  const abrirCobro = (venta) => {
    setModalCobro(venta);
    setMedioCobro('efectivo');
    setErrorModal('');
  };

  const confirmarCobro = async () => {
    if (!modalCobro) return;
    setOccupado(true);
    setErrorModal('');
    try {
      await apiFetch(`${base}/ventas/${modalCobro.id}/medio-pago`, {
        method: 'PATCH',
        body: { medio_pago: medioCobro },
      });
      setModalCobro(null);
      setAviso(t.cobrada);
      await cargar(fecha);
    } catch (err) {
      setErrorModal(mensajeError(err, t.errorCobrar));
    } finally {
      setOccupado(false);
    }
  };

  const abrirAnular = (venta) => {
    setModalAnular(venta);
    setErrorModal('');
  };

  const confirmarAnular = async () => {
    if (!modalAnular) return;
    setOccupado(true);
    setErrorModal('');
    try {
      await apiFetch(`${base}/ventas/${modalAnular.id}/anular`, { method: 'PATCH' });
      setModalAnular(null);
      setAviso(t.anulada);
      await cargar(fecha);
    } catch (err) {
      setErrorModal(mensajeError(err, t.errorAnular));
    } finally {
      setOccupado(false);
    }
  };

  const hayCambiosVenta = JSON.stringify(formVenta) !== JSON.stringify(formVentaInicial)
    || (mostrandoClienteRapido && JSON.stringify(clienteRapido) !== JSON.stringify(clienteVacio()));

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
            onClick={abrirNueva}
            className="inline-flex min-h-12 items-center justify-center rounded-full bg-tinta px-5 text-base font-semibold text-papel"
          >
            {t.nueva}
          </button>
        )}
      </div>

      <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:items-end">
        <div className="space-y-2">
          <label htmlFor="fecha-ventas" className="block text-sm font-semibold">{t.fecha}</label>
          <input
            id="fecha-ventas"
            type="date"
            value={fecha}
            onChange={(event) => setFecha(event.target.value || hoyArgentina())}
            className="min-h-12 rounded-xl border border-borde bg-superficie px-4 text-base outline-none focus:border-cartel"
          />
        </div>
      </div>

      <div className="mt-4 grid gap-3 sm:grid-cols-2">
        <div className="rounded-2xl border border-tinta/15 bg-superficie p-4">
          <p className="text-sm font-semibold text-texto-suave">{t.totalVendido}</p>
          <p className="font-display mt-1 text-2xl font-extrabold text-tinta">
            {formatearPrecio(datos.resumen?.total_vendido ?? '0.00')}
          </p>
        </div>
        <div className="rounded-2xl border border-tinta/15 bg-superficie p-4">
          <p className="text-sm font-semibold text-texto-suave">{t.pendienteCobro}</p>
          <p className="font-display mt-1 text-2xl font-extrabold text-cartel">
            {formatearPrecio(datos.resumen?.total_pendiente ?? '0.00')}
          </p>
        </div>
      </div>

      {error && <p role="alert" className="mt-5 rounded-xl border border-error bg-error-fondo px-4 py-3 text-base text-error">{error}</p>}
      {aviso && <p role="status" className="mt-5 rounded-xl border border-hoja/30 bg-hoja/10 px-4 py-3 text-base text-hoja">{aviso}</p>}

      <section className="mt-6">
        {cargando ? (
          <p className="text-texto-suave">{textos.panel.cargando}</p>
        ) : !datos.ventas?.length ? (
          <p className="rounded-2xl border border-dashed border-tinta/20 bg-superficie p-6 text-center text-texto-suave">{t.sinVentas}</p>
        ) : (
          <ul className="space-y-2">
            {datos.ventas.map((venta) => {
              const anulada = venta.estado === 'anulada';
              const confirmada = venta.estado === 'confirmada';
              const sinDefinir = venta.medio_pago === 'sin_definir';
              return (
                <li key={venta.id} className={`rounded-2xl border border-tinta/15 bg-superficie p-3 sm:p-4 ${anulada ? 'opacity-70' : ''}`}>
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <h2 className="text-base font-bold sm:text-lg">#{venta.numero_pedido}</h2>
                        <span className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold ${confirmada ? 'bg-hoja/10 text-hoja' : 'bg-cartel/10 text-cartel'}`}>
                          {confirmada ? t.estadoConfirmada : t.estadoAnulada}
                        </span>
                        <span className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold ${sinDefinir && confirmada ? 'bg-mostaza/20 text-tinta' : 'bg-papel text-texto-suave'}`}>
                          {etiquetaMedio(venta.medio_pago)}
                        </span>
                      </div>
                      <p className="mt-1 text-sm text-texto-suave">
                        {venta.cliente_nombre || t.clienteMostrador} · {formatearFechaHora(venta.created_at)}
                      </p>
                      <ul className="mt-1 space-y-0.5 text-sm text-texto-suave">
                        {venta.items.map((item) => (
                          <li key={item.id}>
                            {item.tipo === 'promo'
                              ? `${Number(item.cantidad)} ${Number(item.cantidad) === 1 ? t.promoTexto : t.promosTexto} · ${item.descripcion}`
                              : `${formatearCantidad(item.cantidad, item.unidad_venta)} · ${item.descripcion}`}
                          </li>
                        ))}
                      </ul>
                      <p className="mt-1 text-base font-bold text-tinta">{formatearPrecio(venta.total)}</p>
                    </div>
                    {puedeOperar && confirmada && (
                      <div className="flex shrink-0 flex-col gap-2">
                        {sinDefinir && (
                          <button
                            type="button"
                            onClick={() => abrirCobro(venta)}
                            className="inline-flex min-h-10 items-center justify-center rounded-full bg-tinta px-3 text-sm font-semibold text-papel"
                          >
                            {t.cobrar}
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => abrirAnular(venta)}
                          className="inline-flex min-h-10 items-center justify-center rounded-full border border-cartel/40 px-3 text-sm font-semibold text-cartel"
                        >
                          {t.anular}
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

      {modalVenta && (
        <Modal
          titulo={t.nueva}
          onClose={cerrarVentaModal}
          hayCambios={hayCambiosVenta}
          ocupado={occupado}
          footer={(
            <button
              type="submit"
              form="form-venta"
              disabled={occupado || cargandoCatalogos}
              className="inline-flex min-h-12 w-full items-center justify-center rounded-full bg-cartel px-6 text-base font-semibold text-white disabled:opacity-60"
            >
              {occupado ? t.guardando : t.guardarVenta}
            </button>
          )}
        >
          <form id="form-venta" onSubmit={guardarVenta} className="space-y-4">
            <div className="space-y-2">
              <label htmlFor="venta-cliente-buscar" className="block text-sm font-semibold">{t.cliente}</label>
              <input
                id="venta-cliente-buscar"
                type="search"
                value={busquedaCliente}
                onChange={(event) => setBusquedaCliente(event.target.value)}
                placeholder={t.buscadorCliente}
                className="min-h-12 w-full rounded-xl border border-borde bg-papel px-4 text-base outline-none focus:border-cartel"
              />
              <select
                value={formVenta.cliente_id}
                onChange={(event) => setFormVenta({ ...formVenta, cliente_id: event.target.value })}
                className="min-h-12 w-full rounded-xl border border-borde bg-papel px-3 text-base outline-none focus:border-cartel"
              >
                <option value="">{t.mostrador}</option>
                {clientesFiltrados.map((cliente) => (
                  <option key={cliente.id} value={cliente.id}>
                    {cliente.nombre}{cliente.alias ? ` (${cliente.alias})` : ''}{cliente.telefono ? ` · ${cliente.telefono}` : ''}
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={() => { setMostrandoClienteRapido((v) => !v); setErrorCliente(''); }}
                className="min-h-10 rounded-full border border-tinta/20 px-4 text-sm font-semibold text-tinta"
              >
                {mostrandoClienteRapido ? t.cerrarClienteRapido : t.nuevoClienteRapido}
              </button>
              {mostrandoClienteRapido && (
                <div className="mt-2 space-y-3 rounded-2xl border border-tinta/10 bg-papel p-3">
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div className="space-y-1 sm:col-span-2">
                      <label className="block text-xs font-semibold text-texto-suave" htmlFor="rapido-nombre">{t.nombre}</label>
                      <input id="rapido-nombre" value={clienteRapido.nombre}
                        onChange={(e) => setClienteRapido({ ...clienteRapido, nombre: e.target.value })}
                        className="min-h-11 w-full rounded-xl border border-borde bg-superficie px-3 text-base outline-none focus:border-cartel" />
                    </div>
                    <div className="space-y-1">
                      <label className="block text-xs font-semibold text-texto-suave" htmlFor="rapido-telefono">{t.telefono}</label>
                      <input id="rapido-telefono" value={clienteRapido.telefono}
                        onChange={(e) => setClienteRapido({ ...clienteRapido, telefono: e.target.value })}
                        className="min-h-11 w-full rounded-xl border border-borde bg-superficie px-3 text-base outline-none focus:border-cartel" />
                    </div>
                    <div className="space-y-1">
                      <label className="block text-xs font-semibold text-texto-suave" htmlFor="rapido-alias">{t.alias}</label>
                      <input id="rapido-alias" value={clienteRapido.alias}
                        onChange={(e) => setClienteRapido({ ...clienteRapido, alias: e.target.value })}
                        className="min-h-11 w-full rounded-xl border border-borde bg-superficie px-3 text-base outline-none focus:border-cartel" />
                    </div>
                    <div className="space-y-1 sm:col-span-2">
                      <label className="block text-xs font-semibold text-texto-suave" htmlFor="rapido-direccion">{t.direccion}</label>
                      <input id="rapido-direccion" value={clienteRapido.direccion}
                        onChange={(e) => setClienteRapido({ ...clienteRapido, direccion: e.target.value })}
                        className="min-h-11 w-full rounded-xl border border-borde bg-superficie px-3 text-base outline-none focus:border-cartel" />
                    </div>
                  </div>
                  {errorCliente && <p role="alert" className="rounded-xl border border-error bg-error-fondo px-3 py-2 text-sm text-error">{errorCliente}</p>}
                  <button
                    type="button"
                    onClick={guardarClienteRapido}
                    disabled={guardandoCliente}
                    className="inline-flex min-h-11 items-center justify-center rounded-full bg-tinta px-5 text-sm font-semibold text-papel disabled:opacity-60"
                  >
                    {guardandoCliente ? t.guardandoCliente : t.guardarCliente}
                  </button>
                </div>
              )}
            </div>

            <div className="space-y-2">
              <label htmlFor="venta-medio-pago" className="block text-sm font-semibold">{t.medioPago}</label>
              <select
                id="venta-medio-pago"
                value={formVenta.medio_pago}
                onChange={(event) => setFormVenta({ ...formVenta, medio_pago: event.target.value })}
                className="min-h-12 w-full rounded-xl border border-borde bg-papel px-3 text-base outline-none focus:border-cartel"
              >
                <option value="sin_definir">{t.sinDefinir}</option>
                <option value="efectivo">{t.efectivo}</option>
                <option value="transferencia">{t.transferencia}</option>
              </select>
            </div>

            <div>
              <div className="flex items-center justify-between gap-3">
                <h3 className="font-semibold">{t.items}</h3>
                <button type="button" onClick={agregarFila}
                  className="min-h-11 rounded-full border border-tinta/20 px-4 text-sm font-semibold text-tinta">
                  {t.agregarItem}
                </button>
              </div>
              {cargandoCatalogos ? (
                <p className="mt-3 text-sm text-texto-suave">{textos.panel.cargando}</p>
              ) : (
                <div className="mt-3 space-y-3">
                  {formVenta.items.map((item, indice) => {
                    const [tipo, id] = item.tipoValor ? item.tipoValor.split(':') : ['', ''];
                    const producto = tipo === 'producto' ? productos.find((p) => String(p.id) === id) : null;
                    return (
                      <div key={indice} className="grid gap-2 rounded-2xl border border-tinta/10 bg-papel p-3 sm:grid-cols-[1fr_120px_auto] sm:items-end">
                        <div className="space-y-1">
                          <label className="block text-xs font-semibold text-texto-suave">{t.productoOPromo}</label>
                          <select
                            value={item.tipoValor}
                            onChange={(event) => actualizarItem(indice, 'tipoValor', event.target.value)}
                            className="min-h-12 w-full rounded-xl border border-borde bg-superficie px-3 text-base outline-none focus:border-cartel"
                          >
                            <option value="">—</option>
                            <optgroup label={textos.panel.productos}>
                              {productosVendibles.map((p) => (
                                <option key={`producto-${p.id}`} value={`producto:${p.id}`}>
                                  {p.nombre} · {p.unidad_venta === 'kg' ? 'kg' : 'unidad'} · {formatearPrecio(p.precio)}
                                </option>
                              ))}
                            </optgroup>
                            <optgroup label={textos.panel.promos}>
                              {promosVendibles.map((p) => (
                                <option key={`promo-${p.id}`} value={`promo:${p.id}`}>
                                  {p.nombre} · {formatearPrecio(p.precio)}
                                </option>
                              ))}
                            </optgroup>
                          </select>
                          {producto && (
                            <p className="text-xs text-texto-suave">
                              {producto.unidad_venta === 'kg' ? 'Cantidad en kg (hasta 3 decimales)' : 'Cantidad entera (unidades)'}
                            </p>
                          )}
                        </div>
                        <div className="space-y-1">
                          <label className="block text-xs font-semibold text-texto-suave">{t.cantidad}</label>
                          <input
                            inputMode={producto?.unidad_venta === 'unidad' ? 'numeric' : 'decimal'}
                            value={item.cantidad}
                            onChange={(event) => actualizarItem(indice, 'cantidad', event.target.value)}
                            className="min-h-12 w-full rounded-xl border border-borde bg-superficie px-3 text-base outline-none focus:border-cartel"
                          />
                        </div>
                        <button type="button" onClick={() => quitarFila(indice)}
                          className="min-h-12 rounded-full border border-tinta/20 px-4 text-sm font-semibold text-tinta">
                          {t.quitar}
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
            {errorModal && <p role="alert" className="rounded-xl border border-error bg-error-fondo px-4 py-3 text-sm text-error">{errorModal}</p>}
          </form>
        </Modal>
      )}

      {modalCobro && (
        <Modal
          titulo={`${t.modalCobro} #${modalCobro.numero_pedido}`}
          onClose={() => { setModalCobro(null); setErrorModal(''); }}
          ocupado={occupado}
          footer={(
            <button
              type="button"
              onClick={confirmarCobro}
              disabled={occupado}
              className="inline-flex min-h-12 w-full items-center justify-center rounded-full bg-cartel px-6 text-base font-semibold text-white disabled:opacity-60"
            >
              {occupado ? t.cobrando : t.confirmarCobro}
            </button>
          )}
        >
          <p className="text-base font-semibold">{t.medioPagoCobro}</p>
          <p className="mt-1 text-lg font-bold text-tinta">{formatearPrecio(modalCobro.total)}</p>
          <div className="mt-4 space-y-2">
            {['efectivo', 'transferencia'].map((medio) => (
              <label key={medio} className="flex min-h-12 items-center gap-3 rounded-xl border border-borde bg-papel px-4 text-base">
                <input type="radio" name="medio-cobro" className="h-5 w-5 accent-cartel"
                  checked={medioCobro === medio} onChange={() => setMedioCobro(medio)} />
                {medio === 'efectivo' ? t.efectivo : t.transferencia}
              </label>
            ))}
          </div>
          {errorModal && <p role="alert" className="mt-4 rounded-xl border border-error bg-error-fondo px-4 py-3 text-sm text-error">{errorModal}</p>}
        </Modal>
      )}

      {modalAnular && (
        <Modal
          titulo={`${t.modalAnular} #${modalAnular.numero_pedido}`}
          onClose={() => { setModalAnular(null); setErrorModal(''); }}
          ocupado={occupado}
          footer={(
            <div className="flex flex-col gap-2 sm:flex-row">
              <button
                type="button"
                onClick={confirmarAnular}
                disabled={occupado}
                className="inline-flex min-h-12 flex-1 items-center justify-center rounded-full bg-cartel px-6 text-base font-semibold text-white disabled:opacity-60"
              >
                {occupado ? t.anulando : t.confirmarAnularBoton}
              </button>
            </div>
          )}
        >
          <p className="text-base">{t.confirmarAnular}</p>
          <p className="mt-2 text-lg font-bold text-tinta">{formatearPrecio(modalAnular.total)}</p>
          {errorModal && <p role="alert" className="mt-4 rounded-xl border border-error bg-error-fondo px-4 py-3 text-sm text-error">{errorModal}</p>}
        </Modal>
      )}
    </PanelLayout>
  );
}
