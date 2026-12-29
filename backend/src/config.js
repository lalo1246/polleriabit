export const SESSION_SECONDS = 8 * 60 * 60;

export const config = {
  jwtSecret: process.env.JWT_SECRET,
  cookieName: 'polleriabit_token',
  isProduction: process.env.NODE_ENV === 'production',
};

if (!config.jwtSecret) {
  throw new Error('JWT_SECRET debe estar definido en .env');
}
