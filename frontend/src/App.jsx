import { BrowserRouter, Route, Routes } from 'react-router-dom';
import { AuthProvider } from './auth/AuthContext.jsx';
import RutaProtegida from './components/RutaProtegida.jsx';
import RutaRol from './components/RutaRol.jsx';
import ProductosNegocio from './components/ProductosNegocio.jsx';
import VentasNegocio from './components/VentasNegocio.jsx';
import ClientesNegocio from './components/ClientesNegocio.jsx';
import ComprasNegocio from './components/ComprasNegocio.jsx';
import ProveedoresNegocio from './components/ProveedoresNegocio.jsx';
import ResumenNegocio from './components/ResumenNegocio.jsx';
import PromosNegocio from './components/PromosNegocio.jsx';
import CambiarPassword from './pages/CambiarPassword.jsx';
import Catalogo from './pages/Catalogo.jsx';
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
            path="/panel/ventas"
            element={
              <RutaProtegida>
                <RutaRol roles={['dueno', 'empleado']}>
                  <VentasNegocio />
                </RutaRol>
              </RutaProtegida>
            }
          />
          <Route
            path="/panel/clientes"
            element={
              <RutaProtegida>
                <RutaRol roles={['dueno', 'empleado']}>
                  <ClientesNegocio />
                </RutaRol>
              </RutaProtegida>
            }
          />
          <Route
            path="/panel/compras"
            element={
              <RutaProtegida>
                <RutaRol roles={['dueno']}>
                  <ComprasNegocio />
                </RutaRol>
              </RutaProtegida>
            }
          />
          <Route
            path="/panel/proveedores"
            element={
              <RutaProtegida>
                <RutaRol roles={['dueno']}>
                  <ProveedoresNegocio />
                </RutaRol>
              </RutaProtegida>
            }
          />
          <Route
            path="/panel/resumen"
            element={
              <RutaProtegida>
                <RutaRol roles={['dueno']}>
                  <ResumenNegocio />
                </RutaRol>
              </RutaProtegida>
            }
          />
          <Route
            path="/panel/productos"
            element={
              <RutaProtegida>
                <RutaRol roles={['dueno', 'empleado']}>
                  <ProductosNegocio />
                </RutaRol>
              </RutaProtegida>
            }
          />
          <Route
            path="/panel/promos"
            element={
              <RutaProtegida>
                <RutaRol roles={['dueno', 'empleado']}>
                  <PromosNegocio />
                </RutaRol>
              </RutaProtegida>
            }
          />
          <Route
            path="/panel/catalogo"
            element={
              <RutaProtegida>
                <RutaRol roles={['superadmin']}>
                  <Catalogo />
                </RutaRol>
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
          <Route
            path="/panel/negocios/:id/ventas"
            element={
              <RutaProtegida>
                <RutaRol roles={['superadmin']}>
                  <VentasNegocio superadminMode />
                </RutaRol>
              </RutaProtegida>
            }
          />
          <Route
            path="/panel/negocios/:id/clientes"
            element={
              <RutaProtegida>
                <RutaRol roles={['superadmin']}>
                  <ClientesNegocio superadminMode />
                </RutaRol>
              </RutaProtegida>
            }
          />
          <Route
            path="/panel/negocios/:id/compras"
            element={
              <RutaProtegida>
                <RutaRol roles={['superadmin']}>
                  <ComprasNegocio superadminMode />
                </RutaRol>
              </RutaProtegida>
            }
          />
          <Route
            path="/panel/negocios/:id/proveedores"
            element={
              <RutaProtegida>
                <RutaRol roles={['superadmin']}>
                  <ProveedoresNegocio superadminMode />
                </RutaRol>
              </RutaProtegida>
            }
          />
          <Route
            path="/panel/negocios/:id/resumen"
            element={
              <RutaProtegida>
                <RutaRol roles={['superadmin']}>
                  <ResumenNegocio superadminMode />
                </RutaRol>
              </RutaProtegida>
            }
          />
          <Route
            path="/panel/negocios/:id/productos"
            element={
              <RutaProtegida>
                <RutaRol roles={['superadmin']}>
                  <ProductosNegocio superadminMode />
                </RutaRol>
              </RutaProtegida>
            }
          />
          <Route
            path="/panel/negocios/:id/promos"
            element={
              <RutaProtegida>
                <RutaRol roles={['superadmin']}>
                  <PromosNegocio superadminMode />
                </RutaRol>
              </RutaProtegida>
            }
          />
        </Routes>
      </AuthProvider>
    </BrowserRouter>
  );
}
