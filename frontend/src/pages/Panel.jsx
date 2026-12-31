import { useAuth } from '../auth/AuthContext.jsx';
import PanelLayout from '../components/PanelLayout.jsx';
import { SITE } from '../config.js';
import PanelSuperadmin from './PanelSuperadmin.jsx';

const { textos } = SITE;

function PanelUsuario() {
  const { usuario } = useAuth();

  return (
    <PanelLayout>
      <div className="mx-auto max-w-xl">
        <div className="rounded-3xl border border-tinta/15 bg-superficie p-5 sm:p-8">
          <h1 className="font-display text-2xl font-extrabold sm:text-3xl">{textos.panel.titulo}</h1>

          <dl className="mt-6 divide-y divide-tinta/10">
            <div className="flex flex-col gap-1 py-4 sm:flex-row sm:justify-between">
              <dt className="text-sm font-semibold text-texto-suave">{textos.panel.nombre}</dt>
              <dd className="text-base font-medium">{usuario.nombre}</dd>
            </div>
            <div className="flex flex-col gap-1 py-4 sm:flex-row sm:justify-between">
              <dt className="text-sm font-semibold text-texto-suave">{textos.panel.rol}</dt>
              <dd className="text-base font-medium">{textos.panel.roles[usuario.rol] || usuario.rol}</dd>
            </div>
            <div className="flex flex-col gap-1 py-4 sm:flex-row sm:justify-between">
              <dt className="text-sm font-semibold text-texto-suave">{textos.panel.negocio}</dt>
              <dd className="text-base font-medium">{usuario.negocio_nombre || textos.panel.sinNegocio}</dd>
            </div>
          </dl>
        </div>
      </div>
    </PanelLayout>
  );
}

export default function Panel() {
  const { usuario } = useAuth();
  if (usuario?.rol === 'superadmin') {
    return <PanelSuperadmin />;
  }
  return <PanelUsuario />;
}
