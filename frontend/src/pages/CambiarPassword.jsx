import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../auth/AuthContext.jsx';
import { SITE } from '../config.js';

const { textos } = SITE;
const t = textos.cambiarPassword;

export default function CambiarPassword() {
  const { usuario, cambiarPassword, logout } = useAuth();
  const navigate = useNavigate();
  const [actual, setActual] = useState('');
  const [nueva, setNueva] = useState('');
  const [repetida, setRepetida] = useState('');
  const [error, setError] = useState('');
  const [exito, setExito] = useState('');
  const [enviando, setEnviando] = useState(false);
  const [saliendo, setSaliendo] = useState(false);

  const forzado = Boolean(usuario?.debe_cambiar_password);

  const handleSubmit = async (event) => {
    event.preventDefault();
    setError('');
    setExito('');

    if (nueva.length < 8) {
      setError(t.errorCorta);
      return;
    }
    if (nueva !== repetida) {
      setError(t.errorCoincide);
      return;
    }
    if (nueva === actual) {
      setError(t.errorIgual);
      return;
    }

    setEnviando(true);
    try {
      await cambiarPassword(actual, nueva, repetida);
      setActual('');
      setNueva('');
      setRepetida('');
      setExito(t.exito);
      navigate('/panel', { replace: true });
    } catch (err) {
      if (err.status === 429) {
        setError(t.errorLimite);
      } else if (err.status === 400 && /actual es incorrecta/i.test(err.message || '')) {
        setError(t.errorActual);
      } else if (err.status === 400 && err.message) {
        setError(err.message);
      } else if (err.status === 0) {
        setError(t.errorServidor);
      } else if (err.status === 401) {
        navigate('/ingresar', { replace: true });
      } else {
        setError(t.errorGenerico);
      }
    } finally {
      setEnviando(false);
    }
  };

  const handleLogout = async () => {
    setError('');
    setSaliendo(true);
    try {
      await logout();
      navigate('/ingresar', { replace: true });
    } catch {
      setError(textos.erroresSesion.servidor);
    } finally {
      setSaliendo(false);
    }
  };

  return (
    <div className="min-h-screen bg-papel">
      <header className="border-b border-tinta/15 bg-superficie">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-4 px-5 py-4">
          <span className="font-display text-2xl font-extrabold tracking-tight text-cartel">{SITE.nombre}</span>
          {forzado ? (
            <button
              type="button"
              onClick={handleLogout}
              disabled={saliendo}
              className="inline-flex min-h-11 items-center rounded-full border border-tinta/20 px-4 text-sm font-semibold text-tinta disabled:opacity-60"
            >
              {saliendo ? textos.panel.cerrando : textos.panel.cerrarSesion}
            </button>
          ) : (
            <Link
              to="/panel"
              className="inline-flex min-h-11 items-center rounded-full border border-tinta/20 px-4 text-sm font-semibold text-tinta"
            >
              {t.volverPanel}
            </Link>
          )}
        </div>
      </header>

      <main className="mx-auto max-w-md px-5 py-12 sm:py-20">
        <div className="rounded-3xl border border-tinta/15 bg-superficie p-6 sm:p-8">
          <h1 className="font-display text-2xl font-extrabold sm:text-3xl">{t.titulo}</h1>
          <p className="mt-2 text-base text-texto-suave">{forzado ? t.obligatorio : t.subtitulo}</p>

          <form onSubmit={handleSubmit} className="mt-8 space-y-5">
            <div className="space-y-2">
              <label htmlFor="password-actual" className="block text-sm font-semibold">{t.actual}</label>
              <input
                id="password-actual"
                name="password-actual"
                type="password"
                autoComplete="current-password"
                required
                value={actual}
                onChange={(event) => setActual(event.target.value)}
                className="min-h-12 w-full rounded-xl border border-borde bg-papel px-4 text-base text-texto outline-none focus:border-cartel"
              />
            </div>

            <div className="space-y-2">
              <label htmlFor="password-nueva" className="block text-sm font-semibold">{t.nueva}</label>
              <input
                id="password-nueva"
                name="password-nueva"
                type="password"
                autoComplete="new-password"
                minLength={8}
                required
                value={nueva}
                onChange={(event) => setNueva(event.target.value)}
                className="min-h-12 w-full rounded-xl border border-borde bg-papel px-4 text-base text-texto outline-none focus:border-cartel"
              />
            </div>

            <div className="space-y-2">
              <label htmlFor="password-repetida" className="block text-sm font-semibold">{t.repetida}</label>
              <input
                id="password-repetida"
                name="password-repetida"
                type="password"
                autoComplete="new-password"
                minLength={8}
                required
                value={repetida}
                onChange={(event) => setRepetida(event.target.value)}
                className="min-h-12 w-full rounded-xl border border-borde bg-papel px-4 text-base text-texto outline-none focus:border-cartel"
              />
            </div>

            {error && (
              <p role="alert" className="rounded-xl border border-error bg-error-fondo px-4 py-3 text-base text-error">
                {error}
              </p>
            )}
            {exito && (
              <p role="status" className="rounded-xl border border-hoja/30 bg-hoja/10 px-4 py-3 text-base text-hoja">
                {exito}
              </p>
            )}

            <button
              type="submit"
              disabled={enviando}
              className="inline-flex min-h-12 w-full items-center justify-center rounded-xl bg-cartel px-6 text-base font-semibold text-white transition hover:bg-primario-hover disabled:opacity-60"
            >
              {enviando ? t.enviando : t.submit}
            </button>
          </form>
        </div>
      </main>
    </div>
  );
}
