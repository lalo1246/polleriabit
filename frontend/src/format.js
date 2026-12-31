export function formatearPrecio(valor) {
  if (valor === null || valor === undefined || String(valor).trim() === '') return 'Sin precio';
  const numero = Number(valor);
  if (!Number.isFinite(numero)) return `$ ${valor}`;
  const tieneDecimales = Math.abs(numero - Math.round(numero)) > 0.0001;
  const texto = Math.abs(numero).toLocaleString('es-AR', {
    minimumFractionDigits: tieneDecimales ? 2 : 0,
    maximumFractionDigits: tieneDecimales ? 2 : 0,
  });
  return `${numero < 0 ? '-' : ''}$ ${texto}`;
}

export function formatearEntero(valor) {
  const numero = Number(valor);
  if (!Number.isFinite(numero)) return String(valor ?? '');
  return numero.toLocaleString('es-AR', { maximumFractionDigits: 0 });
}

export function formatearUnidades(valor) {
  const numero = Number(valor);
  if (!Number.isFinite(numero)) return '';
  const texto = formatearEntero(numero);
  return `${texto} ${numero === 1 ? 'unidad' : 'unidades'}`;
}

export function formatearCantidad(cantidad, unidadVenta) {
  const numero = Number(cantidad);
  if (!Number.isFinite(numero)) return String(cantidad ?? '');
  if (unidadVenta === 'unidad') {
    const texto = formatearEntero(numero);
    return `${texto} ${numero === 1 ? 'unidad' : 'unidades'}`;
  }
  return `${numero.toLocaleString('es-AR', { maximumFractionDigits: 3 })} kg`;
}

export function hoyArgentina() {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Argentina/Buenos_Aires',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
}

export function formatearFechaHora(valor) {
  if (!valor) return '';
  const fecha = new Date(valor);
  if (Number.isNaN(fecha.getTime())) return String(valor);
  return fecha.toLocaleString('es-AR', {
    timeZone: 'America/Argentina/Buenos_Aires',
    day: '2-digit',
    month: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function formatearFecha(valor) {
  if (!valor) return '';
  const fecha = new Date(valor);
  if (Number.isNaN(fecha.getTime())) return String(valor);
  return fecha.toLocaleDateString('es-AR', {
    timeZone: 'America/Argentina/Buenos_Aires',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });
}
