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

  useEffect(() => {
    const onPasswordRequired = () => recargar().catch(() => {});
    window.addEventListener('polleriabit:password-change-required', onPasswordRequired);
    return () => window.removeEventListener('polleriabit:password-change-required', onPasswordRequired);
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

  const cambiarPassword = useCallback(
    async (passwordActual, passwordNueva, passwordRepetida) => {
      const data = await apiFetch('/api/auth/password', {
        method: 'POST',
        body: {
          password_actual: passwordActual,
          password_nueva: passwordNueva,
          password_repetida: passwordRepetida,
        },
      });
      return recargar().then(() => data);
    },
    [recargar]
  );

  const value = useMemo(
    () => ({ usuario, cargando, login, logout, recargar, cambiarPassword }),
    [usuario, cargando, login, logout, recargar, cambiarPassword]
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
