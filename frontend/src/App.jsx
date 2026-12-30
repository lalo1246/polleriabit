import { BrowserRouter, Route, Routes } from 'react-router-dom';
import { AuthProvider } from './auth/AuthContext.jsx';
import RutaProtegida from './components/RutaProtegida.jsx';
import RutaRol from './components/RutaRol.jsx';
import CambiarPassword from './pages/CambiarPassword.jsx';
import Ingresar from './pages/Ingresar.jsx';
import Landing from './pages/Landing.jsx';
import NegocioDetalle from './pages/NegocioDetalle.jsx';
import Panel from './pages/Panel.jsx';

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <Routes>
          <Route path="/" element={<Landing />} />
          <Route path="/ingresar" element={<Ingresar />} />
          <Route
            path="/panel"
            element={
              <RutaProtegida>
                <Panel />
              </RutaProtegida>
            }
          />
          <Route
            path="/cambiar-password"
            element={
              <RutaProtegida>
                <CambiarPassword />
              </RutaProtegida>
            }
          />
          <Route
            path="/panel/negocios/:id"
            element={
              <RutaProtegida>
                <RutaRol roles={['superadmin']}>
                  <NegocioDetalle />
                </RutaRol>
              </RutaProtegida>
            }
          />
        </Routes>
      </AuthProvider>
    </BrowserRouter>
  );
}
