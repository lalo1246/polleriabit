import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { apiFetch, ApiError } from '../api.js';
import { SITE } from '../config.js';

const { textos } = SITE;
const t = textos.detalleNegocio;
const ta = textos.admin;

const secciones = [
  { key: 'usuarios', path: 'usuarios', label: t.usuarios },
  { key: 'productos', path: 'productos', label: t.productos },
  { key: 'ventas', path: 'ventas', label: t.ventas },
  { key: 'compras', path: 'compras', label: t.compras },
];

function mensajeError(error) {
  if (error instanceof ApiError && error.status === 0) return textos.login.errorServidor;
  if (error instanceof ApiError && error.message) return error.message;
  return t.errorCarga;
}

function Tabla({ columnas, filas, renderFila }) {
  if (!filas.length) return <p className="text-sm text-texto-suave">{t.sinDatos}</p>;
  return (
    <div className="overflow-x-auto">
      <table className="min-w-full border-collapse text-left text-sm">
        <thead>
          <tr className="border-b border-tinta/15 text-texto-suave">
            {columnas.map((c) => <th key={c} className="px-2 py-3 font-semibold">{c}</th>)}
          </tr>
        </thead>
        <tbody className="divide-y divide-tinta/10">
          {filas.map((fila) => (
            <tr key={fila.id}>{renderFila(fila).map((celda, i) => <td key={i} className="px-2 py-3 align-top">{celda}</td>)}</tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export default function NegocioDetalle() {
  const { id } = useParams();
  const [negocio, setNegocio] = useState(null);
  const [seccion, setSeccion] = useState('usuarios');
  const [datos, setDatos] = useState({ usuarios: [], productos: [], ventas: [], compras: [] });
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState('');

  const cargar = useCallback(async () => {
    setCargando(true);
    setError('');
    try {
      const [n, usuarios, productos, ventas, compras] = await Promise.all([
        apiFetch(`/api/negocios/${id}`),
        apiFetch(`/api/negocios/${id}/usuarios`),
        apiFetch(`/api/negocios/${id}/productos`),
        apiFetch(`/api/negocios/${id}/ventas`),
        apiFetch(`/api/negocios/${id}/compras`),
      ]);
      setNegocio(n);
      setDatos({ usuarios, productos, ventas, compras });
    } catch (err) {
      setError(mensajeError(err));
    } finally {
      setCargando(false);
    }
  }, [id]);

  useEffect(() => { cargar(); }, [cargar]);

  const contenido = {
    usuarios: (
      <Tabla
        columnas={[t.columnas.nombre, t.columnas.email, t.columnas.rol, t.columnas.activo]}
        filas={datos.usuarios}
        renderFila={(u) => [u.nombre, u.email, textos.panel.roles[u.rol] || u.rol, u.activo ? 'Sí' : 'No']}
      />
    ),
    productos: (
      <Tabla
        columnas={[t.columnas.nombre, t.columnas.unidad, t.columnas.precio, t.columnas.activo]}
        filas={datos.productos}
        renderFila={(p) => [p.nombre, p.unidad_venta, `$ ${p.precio}`, p.activo ? 'Sí' : 'No']}
      />
    ),
    ventas: (
      <Tabla
        columnas={[t.columnas.pedido, t.columnas.fecha, t.columnas.estado, t.columnas.total]}
        filas={datos.ventas}
        renderFila={(v) => [`#${v.numero_pedido}`, new Date(v.created_at).toLocaleString('es-AR'), v.estado, `$ ${v.total}`]}
      />
    ),
    compras: (
      <Tabla
        columnas={[t.columnas.fecha, t.columnas.insumo, t.columnas.cantidad, t.columnas.costo]}
        filas={datos.compras}
        renderFila={(c) => [new Date(c.fecha).toLocaleString('es-AR'), c.insumo, c.cantidad, `$ ${c.costo_total}`]}
      />
    ),
  };

  return (
    <div className="min-h-screen bg-papel">
      <header className="border-b border-tinta/15 bg-superficie">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-5 py-4 sm:px-8">
          <span className="font-display text-2xl font-extrabold tracking-tight text-cartel">{SITE.nombre}</span>
          <Link to="/panel" className="inline-flex min-h-11 items-center rounded-full border border-tinta/20 px-4 text-sm font-semibold text-tinta">
            {t.volver}
          </Link>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-5 py-8 sm:px-8 sm:py-12">
        {cargando ? (
          <p className="text-texto-suave">{textos.panel.cargando}</p>
        ) : error ? (
          <p role="alert" className="rounded-xl border border-error bg-error-fondo px-4 py-3 text-base text-error">{error}</p>
        ) : (
          <>
            <div className="rounded-3xl border border-tinta/15 bg-superficie p-5 sm:p-6">
              <p className="text-sm font-semibold text-hoja">{t.viendo}</p>
              <div className="mt-2 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <h1 className="font-display text-3xl font-extrabold sm:text-4xl">{negocio.nombre}</h1>
                <span className={`inline-flex w-fit rounded-full px-3 py-1 text-sm font-semibold ${negocio.estado === 'activo' ? 'bg-hoja/10 text-hoja' : 'bg-cartel/10 text-cartel'}`}>
                  {negocio.estado === 'activo' ? ta.activo : ta.suspendido}
                </span>
              </div>
              <p className="mt-3 text-sm text-texto-suave">{t.soloLectura}</p>
              <div className="mt-4 flex flex-col gap-2 sm:flex-row">
                <Link
                  to={`/panel/negocios/${id}/productos`}
                  className="inline-flex min-h-11 items-center justify-center rounded-full bg-tinta px-5 text-sm font-semibold text-papel"
                >
                  {ta.gestionarProductos}
                </Link>
                <Link
                  to={`/panel/negocios/${id}/promos`}
                  className="inline-flex min-h-11 items-center justify-center rounded-full bg-tinta px-5 text-sm font-semibold text-papel"
                >
                  {ta.gestionarPromos}
                </Link>
              </div>
            </div>

            <div className="mt-6 flex gap-2 overflow-x-auto pb-1">
              {secciones.map((s) => (
                <button key={s.key} type="button" onClick={() => setSeccion(s.key)}
                  className={`min-h-11 shrink-0 rounded-full px-4 text-sm font-semibold ${seccion === s.key ? 'bg-tinta text-papel' : 'border border-tinta/20 bg-superficie text-tinta'}`}>
                  {s.label} ({datos[s.key].length})
                </button>
              ))}
            </div>

            <section className="mt-4 rounded-3xl border border-tinta/15 bg-superficie p-5 sm:p-6">
              <h2 className="font-display mb-4 text-xl font-extrabold">{secciones.find((s) => s.key === seccion).label}</h2>
              {contenido[seccion]}
            </section>
          </>
        )}
      </main>
    </div>
  );
}
