import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { apiFetch, ApiError } from '../api.js';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [usuario, setUsuario] = useState(null);
  const [cargando, setCargando] = useState(true);

  const recargar = useCallback(async () => {
    try {
      const me = await apiFetch('/api/auth/me');
      setUsuario(me);
      return me;
    } catch (error) {
      setUsuario(null);
      if (error instanceof ApiError && error.status === 0) {
        throw error;
      }
      return null;
    } finally {
      setCargando(false);
    }
  }, []);

  useEffect(() => {
    recargar().catch(() => {});
  }, [recargar]);

  const login = useCallback(
    async (email, password) => {
      await apiFetch('/api/auth/login', { method: 'POST', body: { email, password } });
      return recargar();
    },
    [recargar]
  );

  const logout = useCallback(async () => {
    await apiFetch('/api/auth/logout', { method: 'POST' });
    setUsuario(null);
  }, []);

  const value = useMemo(
    () => ({ usuario, cargando, login, logout, recargar }),
    [usuario, cargando, login, logout, recargar]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth debe usarse dentro de AuthProvider');
  }
  return context;
}
