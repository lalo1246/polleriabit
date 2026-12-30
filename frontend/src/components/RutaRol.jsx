import { Navigate } from 'react-router-dom';
import { useAuth } from '../auth/AuthContext.jsx';
import { SITE } from '../config.js';

export default function RutaRol({ roles, children }) {
  const { usuario, cargando } = useAuth();

  if (cargando) {
    return (
      <main className="min-h-screen flex items-center justify-center p-6 bg-papel">
        <p className="text-base text-texto-suave">{SITE.textos.panel.cargando}</p>
      </main>
    );
  }

  if (!usuario) {
    return <Navigate to="/ingresar" replace />;
  }

  if (!roles.includes(usuario.rol)) {
    return <Navigate to="/panel" replace />;
  }

  return children;
}
