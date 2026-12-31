import { useCallback, useEffect, useMemo, useState } from 'react';
import { apiFetch, ApiError } from '../api.js';
import PanelLayout from '../components/PanelLayout.jsx';
import Modal from '../components/Modal.jsx';
import { SITE } from '../config.js';
import { formatearUnidades } from '../format.js';

const { textos } = SITE;
const t = textos.catalogo;

const formVacio = { nombre: '', unidad_venta: 'kg', unidades_que_descuenta: '1', insumo_sugerido: 'Pollo' };

function mensajeError(error, fallback) {
  if (error instanceof ApiError && error.status === 0) return textos.login.errorServidor;
  if (error instanceof ApiError && error.message) return error.message;
  return fallback;
}

export default function Catalogo() {
  const [items, setItems] = useState([]);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState('');
  const [aviso, setAviso] = useState('');
  const [errorModal, setErrorModal] = useState('');
  const [ocupado, setOcupado] = useState(false);
  const [busqueda, setBusqueda] = useState('');
  const [modal, setModal] = useState(false);
  const [editandoId, setEditandoId] = useState(null);
  const [form, setForm] = useState(formVacio);
  const [formInicial, setFormInicial] = useState(formVacio);

  const cargar = useCallback(async () => {
    setError('');
    try {
      const data = await apiFetch('/api/catalogo-productos');
      setItems(Array.isArray(data) ? data : []);
    } catch (err) {
      setError(mensajeError(err, t.errorCarga));
    } finally {
      setCargando(false);
    }
  }, []);

  useEffect(() => { cargar(); }, [cargar]);

  const filtrados = useMemo(() => {
    const texto = busqueda.trim().toLowerCase();
    if (!texto) return items;
    return items.filter((item) => item.nombre.toLowerCase().includes(texto)
      || item.insumo_sugerido.toLowerCase().includes(texto));
  }, [items, busqueda]);

  const abrirNuevo = () => {
    const inicial = { ...formVacio };
    setEditandoId(null);
    setForm(inicial);
    setFormInicial(inicial);
    setErrorModal('');
    setAviso('');
    setModal(true);
  };

  const abrirEdicion = (item) => {
    const inicial = {
      nombre: item.nombre,
      unidad_venta: item.unidad_venta,
      unidades_que_descuenta: String(Number(item.unidades_que_descuenta)),
      insumo_sugerido: item.insumo_sugerido,
    };
    setEditandoId(item.id);
    setForm(inicial);
    setFormInicial(inicial);
    setErrorModal('');
    setAviso('');
    setModal(true);
  };

  const cerrarModal = () => {
    setModal(false);
    setEditandoId(null);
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
      unidad_venta: form.unidad_venta,
      unidades_que_descuenta: String(form.unidades_que_descuenta).trim(),
      insumo_sugerido: form.insumo_sugerido.trim(),
    };
    try {
      if (editandoId) {
        await apiFetch(`/api/catalogo-productos/${editandoId}`, { method: 'PATCH', body });
      } else {
        await apiFetch('/api/catalogo-productos', { method: 'POST', body });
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

  const hayCambios = JSON.stringify(form) !== JSON.stringify(formInicial);

  return (
    <PanelLayout>
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="font-display text-3xl font-extrabold sm:text-4xl">{t.titulo}</h1>
          <p className="mt-2 text-base text-texto-suave">{t.subtitulo}</p>
        </div>
        <button
          type="button"
          onClick={abrirNuevo}
          className="inline-flex min-h-12 items-center justify-center rounded-full bg-tinta px-5 text-base font-semibold text-papel"
        >
          {t.nuevo}
        </button>
      </div>

      {aviso && <p role="status" className="mt-5 rounded-xl border border-hoja/30 bg-hoja/10 px-4 py-3 text-base text-hoja">{aviso}</p>}
      {error && <p role="alert" className="mt-5 rounded-xl border border-error bg-error-fondo px-4 py-3 text-base text-error">{error}</p>}

      <div className="mt-6">
        <label className="sr-only" htmlFor="buscar-catalogo">{t.buscador}</label>
        <input
          id="buscar-catalogo"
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
        ) : items.length === 0 ? (
          <p className="rounded-2xl border border-dashed border-tinta/20 bg-superficie p-6 text-center text-texto-suave">{t.sinDatos}</p>
        ) : filtrados.length === 0 ? (
          <p className="rounded-2xl border border-dashed border-tinta/20 bg-superficie p-6 text-center text-texto-suave">{t.sinResultados}</p>
        ) : (
          <ul className="space-y-2">
            {filtrados.map((item) => (
              <li key={item.id} className="rounded-2xl border border-tinta/15 bg-superficie p-3 sm:p-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <h2 className="truncate text-base font-bold sm:text-lg">{item.nombre}</h2>
                    <p className="mt-1 text-sm text-texto-suave">
                      {item.unidad_venta === 'kg' ? t.kg : formatearUnidades(item.unidades_que_descuenta)}
                      {` · ${t.insumoSugerido}: ${item.insumo_sugerido}`}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => abrirEdicion(item)}
                    className="inline-flex min-h-10 shrink-0 items-center justify-center rounded-full border border-tinta/20 px-3 text-sm font-semibold text-tinta"
                  >
                    {t.editar}
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      {modal && (
        <Modal
          titulo={editandoId ? t.modalEditar : t.modalNuevo}
          onClose={cerrarModal}
          hayCambios={hayCambios}
          ocupado={ocupado}
          footer={(
            <button
              type="submit"
              form="form-catalogo"
              disabled={ocupado}
              className="inline-flex min-h-12 w-full items-center justify-center rounded-full bg-cartel px-6 text-base font-semibold text-white disabled:opacity-60"
            >
              {ocupado ? t.guardando : t.guardar}
            </button>
          )}
        >
          <form id="form-catalogo" onSubmit={guardar} className="space-y-4">
            <div className="space-y-2">
              <label htmlFor="cat-nombre" className="block text-sm font-semibold">{t.nombre}</label>
              <input id="cat-nombre" required maxLength={150} value={form.nombre}
                onChange={(e) => setForm({ ...form, nombre: e.target.value })}
                className="min-h-12 w-full rounded-xl border border-borde bg-papel px-4 text-base outline-none focus:border-cartel" />
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <label htmlFor="cat-unidad" className="block text-sm font-semibold">{t.unidadVenta}</label>
                <select id="cat-unidad" value={form.unidad_venta}
                  onChange={(e) => setForm({ ...form, unidad_venta: e.target.value })}
                  className="min-h-12 w-full rounded-xl border border-borde bg-papel px-3 text-base outline-none focus:border-cartel">
                  <option value="kg">{t.kg}</option>
                  <option value="unidad">{t.unidad}</option>
                </select>
              </div>
              <div className="space-y-2">
                <label htmlFor="cat-unidades" className="block text-sm font-semibold">{t.unidadesDescuenta}</label>
                <input id="cat-unidades" required inputMode="decimal" value={form.unidades_que_descuenta}
                  onChange={(e) => setForm({ ...form, unidades_que_descuenta: e.target.value })}
                  className="min-h-12 w-full rounded-xl border border-borde bg-papel px-4 text-base outline-none focus:border-cartel" />
              </div>
            </div>
            <div className="space-y-2">
              <label htmlFor="cat-insumo" className="block text-sm font-semibold">{t.insumoSugerido}</label>
              <input id="cat-insumo" required maxLength={120} value={form.insumo_sugerido}
                onChange={(e) => setForm({ ...form, insumo_sugerido: e.target.value })}
                className="min-h-12 w-full rounded-xl border border-borde bg-papel px-4 text-base outline-none focus:border-cartel" />
            </div>
            {errorModal && <p role="alert" className="rounded-xl border border-error bg-error-fondo px-4 py-3 text-sm text-error">{errorModal}</p>}
          </form>
        </Modal>
      )}
    </PanelLayout>
  );
}
