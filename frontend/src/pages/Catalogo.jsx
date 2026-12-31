import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { apiFetch, ApiError } from '../api.js';
import { SITE } from '../config.js';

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
  const [errorForm, setErrorForm] = useState('');
  const [ocupado, setOcupado] = useState(false);
  const [mostrandoForm, setMostrandoForm] = useState(false);
  const [editandoId, setEditandoId] = useState(null);
  const [form, setForm] = useState(formVacio);

  const cargar = useCallback(async () => {
    setError('');
    try {
      setItems(await apiFetch('/api/catalogo-productos'));
    } catch (err) {
      setError(mensajeError(err, t.errorCarga));
    } finally {
      setCargando(false);
    }
  }, []);

  useEffect(() => { cargar(); }, [cargar]);

  const abrirNuevo = () => {
    setEditandoId(null);
    setForm(formVacio);
    setErrorForm('');
    setAviso('');
    setMostrandoForm(true);
  };

  const abrirEdicion = (item) => {
    setEditandoId(item.id);
    setForm({
      nombre: item.nombre,
      unidad_venta: item.unidad_venta,
      unidades_que_descuenta: String(item.unidades_que_descuenta),
      insumo_sugerido: item.insumo_sugerido,
    });
    setErrorForm('');
    setAviso('');
    setMostrandoForm(true);
  };

  const cerrarForm = () => {
    setMostrandoForm(false);
    setEditandoId(null);
    setForm(formVacio);
    setErrorForm('');
  };

  const guardar = async (event) => {
    event.preventDefault();
    setOcupado(true);
    setErrorForm('');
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
      setMostrandoForm(false);
      setEditandoId(null);
      setForm(formVacio);
      setAviso(t.guardado);
      await cargar();
    } catch (err) {
      setErrorForm(mensajeError(err, t.errorGuardar));
    } finally {
      setOcupado(false);
    }
  };

  return (
    <div className="min-h-screen bg-papel">
      <header className="border-b border-tinta/15 bg-superficie">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-5 py-4 sm:px-8">
          <span className="font-display text-2xl font-extrabold tracking-tight text-cartel">{SITE.nombre}</span>
          <Link to="/panel" className="inline-flex min-h-11 items-center rounded-full border border-tinta/20 px-4 text-sm font-semibold text-tinta">
            {t.volver}
          </Link>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-5 py-8 sm:px-8 sm:py-12">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h1 className="font-display text-3xl font-extrabold sm:text-4xl">{t.titulo}</h1>
            <p className="mt-2 text-base text-texto-suave">{t.subtitulo}</p>
          </div>
          <button type="button" onClick={mostrandoForm ? cerrarForm : abrirNuevo}
            className="inline-flex min-h-12 w-full items-center justify-center rounded-full bg-tinta px-6 text-base font-semibold text-papel sm:w-auto">
            {mostrandoForm ? t.cancelar : t.nuevo}
          </button>
        </div>

        {mostrandoForm && (
          <form onSubmit={guardar} className="mt-6 rounded-3xl border border-tinta/15 bg-superficie p-5 sm:p-6">
            <h2 className="font-display text-xl font-extrabold">{editandoId ? t.editar : t.nuevo}</h2>
            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              <div className="space-y-2 sm:col-span-2">
                <label htmlFor="cat-nombre" className="block text-sm font-semibold">{t.nombre}</label>
                <input id="cat-nombre" required maxLength={150} value={form.nombre}
                  onChange={(e) => setForm({ ...form, nombre: e.target.value })}
                  className="min-h-12 w-full rounded-xl border border-borde bg-papel px-4 text-base outline-none focus:border-cartel" />
              </div>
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
              <div className="space-y-2 sm:col-span-2">
                <label htmlFor="cat-insumo" className="block text-sm font-semibold">{t.insumoSugerido}</label>
                <input id="cat-insumo" required maxLength={120} value={form.insumo_sugerido}
                  onChange={(e) => setForm({ ...form, insumo_sugerido: e.target.value })}
                  className="min-h-12 w-full rounded-xl border border-borde bg-papel px-4 text-base outline-none focus:border-cartel" />
              </div>
            </div>
            {errorForm && <p role="alert" className="mt-4 rounded-xl border border-error bg-error-fondo px-4 py-3 text-base text-error">{errorForm}</p>}
            <button type="submit" disabled={ocupado}
              className="mt-5 inline-flex min-h-12 w-full items-center justify-center rounded-full bg-cartel px-6 text-base font-semibold text-white disabled:opacity-60 sm:w-auto">
              {ocupado ? t.guardando : t.guardar}
            </button>
          </form>
        )}

        {aviso && <p role="status" className="mt-6 rounded-xl border border-hoja/30 bg-hoja/10 px-4 py-3 text-base text-hoja">{aviso}</p>}
        {error && <p role="alert" className="mt-6 rounded-xl border border-error bg-error-fondo px-4 py-3 text-base text-error">{error}</p>}

        {cargando ? (
          <p className="mt-8 text-texto-suave">{textos.panel.cargando}</p>
        ) : items.length === 0 ? (
          <p className="mt-8 text-texto-suave">{t.sinDatos}</p>
        ) : (
          <ul className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {items.map((item) => (
              <li key={item.id} className="rounded-2xl border border-tinta/15 bg-superficie p-5">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h2 className="font-display text-xl font-extrabold">{item.nombre}</h2>
                    <p className="mt-1 text-sm text-texto-suave">
                      {item.unidad_venta === 'kg' ? t.kg : t.unidad} · descuenta {item.unidades_que_descuenta}
                    </p>
                    <p className="mt-1 text-sm text-texto-suave">{t.insumoSugerido}: {item.insumo_sugerido}</p>
                  </div>
                  <button type="button" onClick={() => abrirEdicion(item)}
                    className="min-h-11 shrink-0 rounded-full border border-tinta/20 px-4 text-sm font-semibold text-tinta">
                    {t.editar}
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </main>
    </div>
  );
}
