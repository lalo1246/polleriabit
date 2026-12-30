import { useState } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { useAuth } from '../auth/AuthContext.jsx';
import { SITE } from '../config.js';

const { textos } = SITE;

export default function Ingresar() {
  const { usuario, cargando, login } = useAuth();
  const navigate = useNavigate();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [enviando, setEnviando] = useState(false);

  if (!cargando && usuario) {
    return <Navigate to={usuario.debe_cambiar_password ? '/cambiar-password' : '/panel'} replace />;
  }

  const handleSubmit = async (event) => {
    event.preventDefault();
    setError('');
    setEnviando(true);

    try {
      const sesion = await login(email.trim(), password);
      navigate(sesion?.debe_cambiar_password ? '/cambiar-password' : '/panel', { replace: true });
    } catch (err) {
      if (err.status === 401) {
        setError(textos.login.errorCredenciales);
      } else if (err.status === 429) {
        setError(textos.login.errorIntentos);
      } else if (err.status === 403) {
        setError(textos.erroresSesion.sinAcceso);
      } else if (err.status === 0) {
        setError(textos.login.errorServidor);
      } else {
        setError(textos.login.errorGenerico);
      }
    } finally {
      setEnviando(false);
    }
  };

  return (
    <div className="min-h-screen bg-fondo">
      <header className="border-b border-borde bg-superficie">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-5 py-4">
          <Link to="/" className="text-2xl font-bold tracking-tight text-primario">
            {SITE.nombre}
          </Link>
          <Link
            to="/"
            className="inline-flex min-h-12 items-center justify-center px-2 text-base font-medium text-texto-suave transition hover:text-texto"
          >
            {textos.header.volver}
          </Link>
        </div>
      </header>

      <main className="mx-auto max-w-md px-5 py-12 sm:py-20">
        <div className="rounded-3xl border border-borde bg-superficie p-6 sm:p-8">
          <h1 className="text-2xl font-bold sm:text-3xl">{textos.login.titulo}</h1>
          <p className="mt-2 text-base text-texto-suave">{textos.login.subtitulo}</p>

          <form onSubmit={handleSubmit} className="mt-8 space-y-5">
            <div className="space-y-2">
              <label htmlFor="email" className="block text-sm font-semibold">
                {textos.login.email}
              </label>
              <input
                id="email"
                name="email"
                type="email"
                autoComplete="email"
                inputMode="email"
                required
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                className="min-h-12 w-full rounded-xl border border-borde bg-fondo px-4 text-base text-texto outline-none focus:border-primario"
              />
            </div>

            <div className="space-y-2">
              <label htmlFor="password" className="block text-sm font-semibold">
                {textos.login.password}
              </label>
              <input
                id="password"
                name="password"
                type="password"
                autoComplete="current-password"
                required
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                className="min-h-12 w-full rounded-xl border border-borde bg-fondo px-4 text-base text-texto outline-none focus:border-primario"
              />
            </div>

            {error && (
              <p role="alert" className="rounded-xl border border-error bg-error-fondo px-4 py-3 text-base text-error">
                {error}
              </p>
            )}

            <button
              type="submit"
              disabled={enviando}
              className="inline-flex min-h-12 w-full items-center justify-center rounded-xl bg-primario px-6 text-base font-semibold text-white transition hover:bg-primario-hover disabled:opacity-60"
            >
              {enviando ? textos.login.enviando : textos.login.submit}
            </button>
          </form>
        </div>
      </main>
    </div>
  );
}
