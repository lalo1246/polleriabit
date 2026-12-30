export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      colors: {
        tinta: 'var(--color-tinta)',
        papel: 'var(--color-papel)',
        superficie: 'var(--color-superficie)',
        cartel: 'var(--color-cartel)',
        mostaza: 'var(--color-mostaza)',
        hoja: 'var(--color-hoja)',
        fondo: 'var(--color-fondo)',
        texto: 'var(--color-texto)',
        'texto-suave': 'var(--color-texto-suave)',
        primario: 'var(--color-primario)',
        'primario-hover': 'var(--color-primario-hover)',
        acento: 'var(--color-acento)',
        borde: 'var(--color-borde)',
        error: 'var(--color-error)',
        'error-fondo': 'var(--color-error-fondo)',
        exito: 'var(--color-exito)',
      },
      fontFamily: {
        display: 'var(--font-display)',
        cuerpo: 'var(--font-cuerpo)',
      },
    },
  },
  plugins: [],
};
