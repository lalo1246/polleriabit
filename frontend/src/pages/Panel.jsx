import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../auth/AuthContext.jsx';
import { SITE } from '../config.js';
import PanelSuperadmin from './PanelSuperadmin.jsx';

const { textos } = SITE;

function PanelUsuario() {
  const { usuario, logout } = useAuth();
  const navigate = useNavigate();
  const [cerrando, setCerrando] = useState(false);
  const [error, setError] = useState('');

  const handleLogout = async () => {
    setError('');
    setCerrando(true);
    try {
      await logout();
      navigate('/ingresar', { replace: true });
    } catch {
      setError(textos.erroresSesion.servidor);
    } finally {
      setCerrando(false);
    }
  };

  return (
    <div className="min-h-screen bg-papel">
      <header className="border-b border-tinta/15 bg-superficie">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-5 py-4">
          <span className="font-display text-2xl font-extrabold tracking-tight text-cartel">{SITE.nombre}</span>
          <span className="text-sm font-semibold text-hoja">{textos.panel.titulo}</span>
        </div>
      </header>

      <main className="mx-auto max-w-xl px-5 py-12 sm:py-20">
        <div className="rounded-3xl border border-tinta/15 bg-superficie p-6 sm:p-8">
          <h1 className="font-display text-2xl font-extrabold sm:text-3xl">{textos.panel.titulo}</h1>

          <dl className="mt-8 divide-y divide-tinta/10">
            <div className="flex flex-col gap-1 py-4 sm:flex-row sm:justify-between">
              <dt className="text-sm font-semibold text-texto-suave">{textos.panel.nombre}</dt>
              <dd className="text-base font-medium">{usuario.nombre}</dd>
            </div>
            <div className="flex flex-col gap-1 py-4 sm:flex-row sm:justify-between">
              <dt className="text-sm font-semibold text-texto-suave">{textos.panel.rol}</dt>
              <dd className="text-base font-medium">{textos.panel.roles[usuario.rol] || usuario.rol}</dd>
            </div>
            <div className="flex flex-col gap-1 py-4 sm:flex-row sm:justify-between">
              <dt className="text-sm font-semibold text-texto-suave">{textos.panel.negocio}</dt>
              <dd className="text-base font-medium">{usuario.negocio_nombre || textos.panel.sinNegocio}</dd>
            </div>
          </dl>

          {error && (
            <p role="alert" className="mt-4 rounded-xl border border-error bg-error-fondo px-4 py-3 text-base text-error">
              {error}
            </p>
          )}

          <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:flex-wrap">
            <Link
              to="/panel/productos"
              className="inline-flex min-h-12 items-center justify-center rounded-full bg-tinta px-6 text-base font-semibold text-papel transition hover:opacity-90"
            >
              {textos.panel.productos}
            </Link>
            <Link
              to="/panel/promos"
              className="inline-flex min-h-12 items-center justify-center rounded-full bg-tinta px-6 text-base font-semibold text-papel transition hover:opacity-90"
            >
              {textos.panel.promos}
            </Link>
            <Link
              to="/cambiar-password"
              className="inline-flex min-h-12 items-center justify-center rounded-full border-2 border-tinta px-6 text-base font-semibold text-tinta transition hover:bg-papel"
            >
              {textos.panel.cambiarPassword}
            </Link>
            <button
              type="button"
              onClick={handleLogout}
              disabled={cerrando}
              className="inline-flex min-h-12 items-center justify-center rounded-full border-2 border-tinta px-6 text-base font-semibold text-tinta transition hover:bg-papel disabled:opacity-60"
            >
              {cerrando ? textos.panel.cerrando : textos.panel.cerrarSesion}
            </button>
          </div>
        </div>
      </main>
    </div>
  );
}

export default function Panel() {
  const { usuario } = useAuth();
  if (usuario?.rol === 'superadmin') {
    return <PanelSuperadmin />;
  }
  return <PanelUsuario />;
}
