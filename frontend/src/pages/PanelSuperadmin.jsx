import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { apiFetch, ApiError } from '../api.js';
import { useAuth } from '../auth/AuthContext.jsx';
import { SITE } from '../config.js';

const { textos } = SITE;
const t = textos.admin;

const inicial = { nombre: '', duenoNombre: '', duenoEmail: '', duenoPassword: '' };

function mensajeError(error, fallback) {
  if (error instanceof ApiError && error.status === 0) return textos.login.errorServidor;
  if (error instanceof ApiError && error.message) return error.message;
  return fallback;
}

export default function PanelSuperadmin() {
  const { logout } = useAuth();
  const navigate = useNavigate();
  const [negocios, setNegocios] = useState([]);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState('');
  const [mostrandoForm, setMostrandoForm] = useState(false);
  const [form, setForm] = useState(inicial);
  const [guardando, setGuardando] = useState(false);
  const [errorForm, setErrorForm] = useState('');
  const [aviso, setAviso] = useState('');
  const [ocupado, setOcupado] = useState(null);

  const cargar = useCallback(async () => {
    setError('');
    try {
      const data = await apiFetch('/api/negocios');
      setNegocios(data);
    } catch (err) {
      setError(mensajeError(err, t.errorCarga));
    } finally {
      setCargando(false);
    }
  }, []);

  useEffect(() => {
    cargar();
  }, [cargar]);

  const handleLogout = async () => {
    await logout();
    navigate('/ingresar', { replace: true });
  };

  const handleCrear = async (event) => {
    event.preventDefault();
    setErrorForm('');
    setAviso('');
    setGuardando(true);
    try {
      await apiFetch('/api/negocios', {
        method: 'POST',
        body: {
          nombre: form.nombre.trim(),
          dueno: {
            nombre: form.duenoNombre.trim(),
            email: form.duenoEmail.trim(),
            password: form.duenoPassword,
          },
        },
      });
      setForm(inicial);
      setMostrandoForm(false);
      setAviso(t.creado);
      await cargar();
    } catch (err) {
      setErrorForm(mensajeError(err, t.errorGuardar));
    } finally {
      setGuardando(false);
    }
  };

  const cambiarEstado = async (negocio) => {
    const nuevoEstado = negocio.estado === 'activo' ? 'suspendido' : 'activo';
    const mensaje = nuevoEstado === 'suspendido' ? t.confirmarSuspender : t.confirmarActivar;
    if (!window.confirm(mensaje)) return;
    setOcupado(negocio.id);
    setError('');
    try {
      await apiFetch(`/api/negocios/${negocio.id}/estado`, {
        method: 'PATCH',
        body: { estado: nuevoEstado },
      });
      await cargar();
    } catch (err) {
      setError(mensajeError(err, t.errorCarga));
    } finally {
      setOcupado(null);
    }
  };

  return (
    <div className="min-h-screen bg-papel">
      <header className="border-b border-tinta/15 bg-superficie">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-5 py-4 sm:px-8">
          <span className="font-display text-2xl font-extrabold tracking-tight text-cartel">{SITE.nombre}</span>
          <div className="flex flex-wrap items-center justify-end gap-2">
            <Link
              to="/panel/catalogo"
              className="inline-flex min-h-11 items-center rounded-full border border-tinta/20 px-4 text-sm font-semibold text-tinta"
            >
              {textos.panel.catalogo}
            </Link>
            <Link
              to="/cambiar-password"
              className="inline-flex min-h-11 items-center rounded-full border border-tinta/20 px-4 text-sm font-semibold text-tinta"
            >
              {textos.panel.cambiarPassword}
            </Link>
            <button
              type="button"
              onClick={handleLogout}
              className="inline-flex min-h-11 items-center rounded-full border border-tinta/20 px-4 text-sm font-semibold text-tinta"
            >
              {textos.panel.cerrarSesion}
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-5 py-8 sm:px-8 sm:py-12">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="text-sm font-semibold text-hoja">{textos.panel.roles.superadmin}</p>
            <h1 className="font-display mt-1 text-3xl font-extrabold sm:text-4xl">{t.titulo}</h1>
          </div>
          <button
            type="button"
            onClick={() => { setMostrandoForm((v) => !v); setErrorForm(''); setAviso(''); }}
            className="inline-flex min-h-12 w-full items-center justify-center rounded-full bg-tinta px-6 text-base font-semibold text-papel sm:w-auto"
          >
            {mostrandoForm ? t.cancelar : t.nuevo}
          </button>
        </div>

        {mostrandoForm && (
          <form onSubmit={handleCrear} className="mt-8 rounded-3xl border border-tinta/15 bg-superficie p-5 sm:p-6">
            <h2 className="font-display text-xl font-extrabold">{t.nuevo}</h2>
            <div className="mt-5 grid gap-4 sm:grid-cols-2">
              <div className="space-y-2 sm:col-span-2">
                <label htmlFor="nombre-negocio" className="block text-sm font-semibold">{t.nombreNegocio}</label>
                <input id="nombre-negocio" required value={form.nombre} onChange={(e) => setForm({ ...form, nombre: e.target.value })}
                  className="min-h-12 w-full rounded-xl border border-borde bg-papel px-4 text-base outline-none focus:border-cartel" />
              </div>
              <div className="space-y-2">
                <label htmlFor="dueno-nombre" className="block text-sm font-semibold">{t.nombreDueno}</label>
                <input id="dueno-nombre" required value={form.duenoNombre} onChange={(e) => setForm({ ...form, duenoNombre: e.target.value })}
                  className="min-h-12 w-full rounded-xl border border-borde bg-papel px-4 text-base outline-none focus:border-cartel" />
              </div>
              <div className="space-y-2">
                <label htmlFor="dueno-email" className="block text-sm font-semibold">{t.emailDueno}</label>
                <input id="dueno-email" type="email" inputMode="email" autoComplete="off" required value={form.duenoEmail}
                  onChange={(e) => setForm({ ...form, duenoEmail: e.target.value })}
                  className="min-h-12 w-full rounded-xl border border-borde bg-papel px-4 text-base outline-none focus:border-cartel" />
              </div>
              <div className="space-y-2 sm:col-span-2">
                <label htmlFor="dueno-password" className="block text-sm font-semibold">{t.passwordDueno}</label>
                <input id="dueno-password" type="password" autoComplete="new-password" minLength={8} required value={form.duenoPassword}
                  onChange={(e) => setForm({ ...form, duenoPassword: e.target.value })}
                  className="min-h-12 w-full rounded-xl border border-borde bg-papel px-4 text-base outline-none focus:border-cartel" />
              </div>
            </div>
            {errorForm && <p role="alert" className="mt-4 rounded-xl border border-error bg-error-fondo px-4 py-3 text-base text-error">{errorForm}</p>}
            <button type="submit" disabled={guardando}
              className="mt-5 inline-flex min-h-12 w-full items-center justify-center rounded-full bg-cartel px-6 text-base font-semibold text-white disabled:opacity-60 sm:w-auto">
              {guardando ? t.guardando : t.guardar}
            </button>
          </form>
        )}

        {aviso && <p className="mt-6 rounded-xl border border-hoja/30 bg-hoja/10 px-4 py-3 text-base text-hoja">{aviso}</p>}
        {error && <p role="alert" className="mt-6 rounded-xl border border-error bg-error-fondo px-4 py-3 text-base text-error">{error}</p>}

        <div className="mt-8">
          {cargando ? (
            <p className="text-texto-suave">{textos.panel.cargando}</p>
          ) : negocios.length === 0 ? (
            <p className="text-texto-suave">{t.sinNegocios}</p>
          ) : (
            <ul className="space-y-4">
              {negocios.map((negocio) => (
                <li key={negocio.id} className="rounded-2xl border border-tinta/15 bg-superficie p-5">
                  <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                    <div className="min-w-0 space-y-2">
                      <div className="flex flex-wrap items-center gap-3">
                        <h2 className="font-display text-xl font-extrabold">{negocio.nombre}</h2>
                        <span className={`inline-flex rounded-full px-3 py-1 text-xs font-semibold ${negocio.estado === 'activo' ? 'bg-hoja/10 text-hoja' : 'bg-cartel/10 text-cartel'}`}>
                          {negocio.estado === 'activo' ? t.activo : t.suspendido}
                        </span>
                      </div>
                      <p className="text-sm text-texto-suave">
                        <span className="font-semibold text-tinta">{t.dueno}:</span>{' '}
                        {negocio.dueno_nombre || '—'}
                        {negocio.dueno_email ? <span className="text-texto-suave"> · {negocio.dueno_email}</span> : null}
                      </p>
                    </div>
                    <div className="flex flex-col gap-2 sm:flex-row">
                      <Link to={`/panel/negocios/${negocio.id}`}
                        className="inline-flex min-h-11 items-center justify-center rounded-full bg-tinta px-5 text-sm font-semibold text-papel">
                        {t.verDatos}
                      </Link>
                      <button type="button" disabled={ocupado === negocio.id} onClick={() => cambiarEstado(negocio)}
                        className="inline-flex min-h-11 items-center justify-center rounded-full border border-tinta/25 px-5 text-sm font-semibold text-tinta disabled:opacity-60">
                        {negocio.estado === 'activo' ? t.suspender : t.activar}
                      </button>
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      </main>
    </div>
  );
}
