import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../auth/AuthContext.jsx';
import { SITE } from '../config.js';

const { textos } = SITE;
const t = textos.panel;

function itemsPara(usuario) {
  if (usuario.rol === 'superadmin') {
    return [
      { to: '/panel', label: textos.admin.titulo },
      { to: '/panel/catalogo', label: t.catalogo },
      { to: '/cambiar-password', label: t.cambiarPassword },
    ];
  }
  const items = [
    { to: '/panel', label: t.inicio },
    { to: '/panel/ventas', label: t.ventas },
    { to: '/panel/clientes', label: t.clientes },
    { to: '/panel/productos', label: t.productos },
    { to: '/panel/promos', label: t.promos },
  ];
  if (usuario.rol === 'dueno') {
    items.push(
      { to: '/panel/compras', label: t.compras },
      { to: '/panel/proveedores', label: t.proveedores },
      { to: '/panel/resumen', label: t.resumen }
    );
  }
  items.push({ to: '/cambiar-password', label: t.cambiarPassword });
  return items;
}

function esActivo(item, pathname, rol) {
  if (item.to === '/panel') {
    if (pathname === '/panel') return true;
    return rol === 'superadmin' && pathname.startsWith('/panel/negocios');
  }
  return pathname === item.to || pathname.startsWith(`${item.to}/`);
}

export default function PanelLayout({ children, negocioNombre }) {
  const { usuario, logout } = useAuth();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const [menuAbierto, setMenuAbierto] = useState(false);
  const [saliendo, setSaliendo] = useState(false);

  const nombreVisible = negocioNombre || (usuario.rol === 'superadmin'
    ? t.adminSistema
    : usuario.negocio_nombre || t.sinNegocio);
  const items = itemsPara(usuario);

  useEffect(() => {
    setMenuAbierto(false);
  }, [pathname]);

  useEffect(() => {
    if (!menuAbierto) return undefined;
    const onKeyDown = (event) => {
      if (event.key === 'Escape') setMenuAbierto(false);
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [menuAbierto]);

  const handleLogout = async () => {
    if (saliendo) return;
    setSaliendo(true);
    try {
      await logout();
      navigate('/ingresar', { replace: true });
    } catch {
      setSaliendo(false);
    }
  };

  const contenidoSidebar = (cerrarAlNavegar = false) => (
    <div className="flex h-full min-h-0 flex-col">
      <div className="shrink-0">
        <Link to="/panel" onClick={cerrarAlNavegar ? () => setMenuAbierto(false) : undefined}
          className="font-display inline-block text-2xl font-extrabold tracking-tight text-cartel">
          {SITE.nombre}
        </Link>
        <div className="mt-4 rounded-2xl border border-tinta/10 bg-papel px-3 py-2">
          <p className="text-xs font-semibold uppercase tracking-wide text-texto-suave">{t.navNegocio}</p>
          <p className="mt-0.5 truncate text-sm font-bold text-tinta">{nombreVisible}</p>
        </div>
      </div>

      <nav className="mt-5 flex-1 space-y-1 overflow-y-auto">
        {items.map((item) => {
          const activo = esActivo(item, pathname, usuario.rol);
          return (
            <Link
              key={item.to}
              to={item.to}
              onClick={cerrarAlNavegar ? () => setMenuAbierto(false) : undefined}
              className={`flex min-h-12 items-center rounded-xl px-4 text-base font-semibold transition ${
                activo ? 'bg-tinta text-papel' : 'text-tinta hover:bg-papel'
              }`}
            >
              {item.label}
            </Link>
          );
        })}
      </nav>

      <div className="mt-4 shrink-0 border-t border-tinta/10 pt-4">
        <button
          type="button"
          onClick={handleLogout}
          disabled={saliendo}
          className="flex min-h-12 w-full items-center justify-center rounded-xl border border-tinta/20 px-4 text-base font-semibold text-tinta transition hover:bg-papel disabled:opacity-60"
        >
          {saliendo ? t.cerrando : t.cerrarSesion}
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-papel">
      <aside className="fixed inset-y-0 left-0 z-40 hidden w-64 flex-col border-r border-tinta/15 bg-superficie p-4 lg:flex">
        {contenidoSidebar()}
      </aside>

      <header className="sticky top-0 z-30 flex items-center justify-between gap-3 border-b border-tinta/15 bg-superficie px-4 py-3 lg:hidden">
        <button
          type="button"
          onClick={() => setMenuAbierto(true)}
          aria-label={t.abrirMenu}
          className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-tinta/20 text-tinta"
        >
          <span className="flex flex-col gap-1" aria-hidden="true">
            <span className="block h-0.5 w-5 bg-current" />
            <span className="block h-0.5 w-5 bg-current" />
            <span className="block h-0.5 w-5 bg-current" />
          </span>
        </button>
        <div className="min-w-0 text-center">
          <span className="font-display block truncate text-xl font-extrabold tracking-tight text-cartel">{SITE.nombre}</span>
          <span className="block truncate text-xs font-semibold text-texto-suave">{nombreVisible}</span>
        </div>
        <span className="h-11 w-11 shrink-0" />
      </header>

      {menuAbierto && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <div className="absolute inset-0 bg-tinta/50" onClick={() => setMenuAbierto(false)} aria-hidden="true" />
          <aside className="absolute inset-y-0 left-0 flex w-72 max-w-[85vw] flex-col bg-superficie p-4 shadow-2xl">
            <div className="mb-3 flex justify-end">
              <button
                type="button"
                onClick={() => setMenuAbierto(false)}
                aria-label={t.cerrarMenu}
                className="inline-flex h-11 w-11 items-center justify-center rounded-full border border-tinta/20 text-2xl leading-none text-tinta"
              >
                ×
              </button>
            </div>
            <div className="min-h-0 flex-1">{contenidoSidebar(true)}</div>
          </aside>
        </div>
      )}

      <div className="lg:pl-64">
        <main className="mx-auto max-w-6xl px-4 py-6 sm:px-6 sm:py-8 lg:px-8">{children}</main>
      </div>
    </div>
  );
}
