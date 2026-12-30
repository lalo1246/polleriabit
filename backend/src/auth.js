import jwt from 'jsonwebtoken';
import { config, SESSION_SECONDS } from './config.js';
import { pool } from './db.js';

export function signSession(userId, sesionVersion = 0) {
  return jwt.sign({ sub: String(userId), ver: Number(sesionVersion) }, config.jwtSecret, {
    algorithm: 'HS256',
    expiresIn: SESSION_SECONDS,
  });
}

export function setSessionCookie(res, token) {
  res.cookie(config.cookieName, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: config.isProduction,
    path: '/',
    maxAge: SESSION_SECONDS * 1000,
  });
}

export function clearSessionCookie(res) {
  res.clearCookie(config.cookieName, {
    httpOnly: true,
    sameSite: 'lax',
    secure: config.isProduction,
    path: '/',
  });
}

export async function requireAuth(req, res, next) {
  const token = req.cookies?.[config.cookieName];
  if (!token) {
    return res.status(401).json({ error: 'No autenticado' });
  }

  let payload;
  try {
    payload = jwt.verify(token, config.jwtSecret, { algorithms: ['HS256'] });
  } catch {
    return res.status(401).json({ error: 'Sesión inválida o expirada' });
  }

  try {
    const [rows] = await pool.query(
      `SELECT u.id, u.negocio_id, u.nombre, u.email, u.rol, u.activo,
              u.debe_cambiar_password, u.sesion_version,
              n.nombre AS negocio_nombre, n.estado AS negocio_estado
       FROM usuarios u
       LEFT JOIN negocios n ON n.id = u.negocio_id
       WHERE u.id = ?`,
      [payload.sub]
    );
    const user = rows[0];
    if (!user || !user.activo) {
      return res.status(401).json({ error: 'Sesión inválida' });
    }
    if (Number(payload.ver ?? 0) !== Number(user.sesion_version)) {
      return res.status(401).json({ error: 'Sesión invalidada por cambio de contraseña. Ingresá nuevamente.' });
    }
    if (user.rol === 'superadmin') {
      if (user.negocio_id !== null) {
        return res.status(403).json({ error: 'Configuración de superadmin inválida' });
      }
    } else if (user.negocio_id === null || user.negocio_estado !== 'activo') {
      return res.status(403).json({ error: 'El negocio no está activo' });
    }

    const debeCambiarPassword = Boolean(user.debe_cambiar_password);
    const ruta = String(req.originalUrl || '').split('?')[0];
    const permitidas = ['/api/auth/me', '/api/auth/logout', '/api/auth/password'];
    if (debeCambiarPassword && !permitidas.includes(ruta)) {
      return res.status(403).json({
        error: 'Debés cambiar la contraseña antes de continuar.',
        debe_cambiar_password: true,
      });
    }

    req.auth = {
      userId: Number(user.id),
      negocioId: user.negocio_id === null ? null : Number(user.negocio_id),
      rol: user.rol,
      nombre: user.nombre,
      email: user.email,
      negocioNombre: user.negocio_nombre ?? null,
      debeCambiarPassword,
      sesionVersion: Number(user.sesion_version),
    };
    return next();
  } catch (error) {
    return next(error);
  }
}

export function requireRole(...roles) {
  return (req, res, next) => {
    if (!req.auth) {
      return res.status(401).json({ error: 'No autenticado' });
    }
    if (!roles.includes(req.auth.rol)) {
      return res.status(403).json({ error: 'Sin permiso para esta operación' });
    }
    return next();
  };
}

export function requireNegocio(req, res, next) {
  if (req.auth.negocioId === null) {
    return res.status(403).json({ error: 'Esta operación requiere un negocio activo' });
  }
  return next();
}
