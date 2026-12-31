import { useCallback, useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { apiFetch, ApiError } from '../api.js';
import { useAuth } from '../auth/AuthContext.jsx';
import PanelLayout from './PanelLayout.jsx';
import { SITE } from '../config.js';
import { formatearCantidad, formatearPrecio, hoyArgentina } from '../format.js';

const { textos } = SITE;
const t = textos.resumen;

function mensajeError(error, fallback) {
  if (error instanceof ApiError && error.status === 0) return textos.login.errorServidor;
  if (error instanceof ApiError && error.message) return error.message;
  return fallback;
}

export default function ResumenNegocio({ superadminMode = false }) {
  const { usuario } = useAuth();
  const parametros = useParams();
  const negocioId = superadminMode ? Number(parametros.id) : usuario.negocio_id;
  const base = superadminMode ? `/api/negocios/${negocioId}` : '/api';

  const [negocioNombre, setNegocioNombre] = useState(usuario.negocio_nombre || '');
  const [fecha, setFecha] = useState(hoyArgentina);
  const [datos, setDatos] = useState(null);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState('');

  const cargar = useCallback(async (dia) => {
    setError('');
    try {
      const pedidos = [apiFetch(`${base}/resumen?fecha=${encodeURIComponent(dia)}`)];
      if (superadminMode) pedidos.push(apiFetch(`/api/negocios/${negocioId}`));
      const [resumen, negocio] = await Promise.all(pedidos);
      setDatos(resumen);
      if (superadminMode && negocio) setNegocioNombre(negocio.nombre);
    } catch (err) {
      setError(mensajeError(err, t.errorCarga));
    } finally {
      setCargando(false);
    }
  }, [base, negocioId, superadminMode]);

  useEffect(() => {
    cargar(fecha);
  }, [cargar, fecha]);

  const ganancia = Number(datos?.ganancia_estimada ?? 0);

  return (
    <PanelLayout negocioNombre={negocioNombre}>
      <div>
        <p className="text-sm font-semibold text-hoja">{t.editando}: {negocioNombre || '—'}</p>
        <h1 className="font-display mt-1 text-3xl font-extrabold sm:text-4xl">{t.titulo}</h1>
      </div>

      <div className="mt-6">
        <label htmlFor="fecha-resumen" className="block text-sm font-semibold">{t.fecha}</label>
        <input
          id="fecha-resumen"
          type="date"
          value={fecha}
          onChange={(event) => setFecha(event.target.value || hoyArgentina())}
          className="mt-2 min-h-12 rounded-xl border border-borde bg-superficie px-4 text-base outline-none focus:border-cartel"
        />
      </div>

      {error && <p role="alert" className="mt-5 rounded-xl border border-error bg-error-fondo px-4 py-3 text-base text-error">{error}</p>}

      {cargando ? (
        <p className="mt-6 text-texto-suave">{textos.panel.cargando}</p>
      ) : datos && (
        <>
          <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-2xl border border-tinta/15 bg-superficie p-4">
              <p className="text-sm font-semibold text-texto-suave">{t.totalComprado}</p>
              <p className="font-display mt-1 text-2xl font-extrabold text-tinta">{formatearPrecio(datos.total_comprado)}</p>
            </div>
            <div className="rounded-2xl border border-tinta/15 bg-superficie p-4">
              <p className="text-sm font-semibold text-texto-suave">{t.totalVendido}</p>
              <p className="font-display mt-1 text-2xl font-extrabold text-tinta">{formatearPrecio(datos.total_vendido)}</p>
            </div>
            <div className="rounded-2xl border border-tinta/15 bg-superficie p-4">
              <p className="text-sm font-semibold text-texto-suave">{t.pendienteCobro}</p>
              <p className="font-display mt-1 text-2xl font-extrabold text-cartel">{formatearPrecio(datos.pendiente_cobro)}</p>
            </div>
            <div className="rounded-2xl border border-tinta/15 bg-superficie p-4">
              <p className="text-sm font-semibold text-texto-suave">{t.gananciaEstimada} *</p>
              <p className={`font-display mt-1 text-2xl font-extrabold ${ganancia < 0 ? 'text-cartel' : 'text-hoja'}`}>
                {formatearPrecio(datos.ganancia_estimada)}
              </p>
            </div>
          </div>
          <p className="mt-2 text-xs text-texto-suave">* {t.aclaracion}</p>

          {datos.productos_sin_insumo?.length > 0 && (
            <p role="alert" className="mt-5 rounded-xl border border-mostaza/60 bg-mostaza/15 px-4 py-3 text-sm text-tinta">
              <span className="font-semibold">{t.sinInsumo}</span>{' '}
              {datos.productos_sin_insumo.join(', ')}
            </p>
          )}

          <section className="mt-6">
            <h2 className="font-display text-xl font-extrabold">{t.porInsumo}</h2>
            {datos.por_insumo?.length === 0 ? (
              <p className="mt-3 text-texto-suave">{t.sinDatos}</p>
            ) : (
              <ul className="mt-3 space-y-2">
                {datos.por_insumo.map((item) => (
                  <li key={item.insumo_id} className="rounded-2xl border border-tinta/15 bg-superficie p-3 sm:p-4">
                    <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                      <div>
                        <h3 className="text-base font-bold">{item.insumo_nombre}</h3>
                        <p className="text-xs text-texto-suave">{item.unidad === 'kg' ? t.kg : t.unidadTexto}</p>
                      </div>
                      <dl className="grid grid-cols-2 gap-3 text-sm sm:min-w-[320px]">
                        <div>
                          <dt className="text-texto-suave">{t.comprado}</dt>
                          <dd className="font-semibold text-tinta">{formatearCantidad(item.cantidad_comprada, item.unidad)}</dd>
                        </div>
                        <div>
                          <dt className="text-texto-suave">{t.vendido}</dt>
                          <dd className="font-semibold text-tinta">{formatearCantidad(item.cantidad_vendida, item.unidad)}</dd>
                        </div>
                      </dl>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </>
      )}
    </PanelLayout>
  );
}
