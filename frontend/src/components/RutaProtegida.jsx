import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '../auth/AuthContext.jsx';
import { SITE } from '../config.js';

export default function RutaProtegida({ children }) {
  const { usuario, cargando } = useAuth();
  const { pathname } = useLocation();

  if (cargando) {
    return (
      <main className="min-h-screen flex items-center justify-center p-6">
        <p className="text-base text-texto-suave">{SITE.textos.panel.cargando}</p>
      </main>
    );
  }

  if (!usuario) {
    return <Navigate to="/ingresar" replace />;
  }

  if (usuario.debe_cambiar_password && pathname !== '/cambiar-password') {
    return <Navigate to="/cambiar-password" replace />;
  }

  return children;
}
