import { Link } from 'react-router-dom';
import BalanzaAudio from '../components/BalanzaAudio.jsx';
import { DEMO_URL, SITE } from '../config.js';

const { textos } = SITE;

export default function Landing() {
  return (
    <div className="min-h-screen bg-papel">
      <header className="border-b border-tinta/15 bg-papel">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-5 py-4 sm:px-8 sm:py-5">
          <Link to="/" className="font-display text-3xl font-extrabold tracking-tight text-cartel">
            {SITE.nombre}
          </Link>
          <Link
            to="/ingresar"
            className="inline-flex min-h-12 items-center justify-center rounded-full bg-tinta px-6 text-base font-semibold text-papel"
          >
            {textos.header.ingresar}
          </Link>
        </div>
      </header>

      <main>
        <section className="bg-tinta text-papel">
          <div className="mx-auto grid max-w-6xl items-center gap-10 px-5 py-16 sm:px-8 sm:py-24 lg:grid-cols-12 lg:gap-14">
            <div className="space-y-8 lg:col-span-7">
              <h1 className="font-display text-4xl font-extrabold leading-[1.02] tracking-tight sm:text-6xl lg:text-7xl">
                {textos.hero.titulo}
              </h1>
              <p className="max-w-xl text-lg leading-relaxed text-papel/80">{textos.hero.frase}</p>
              <a
                href={DEMO_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-14 w-full items-center justify-center rounded-full bg-mostaza px-8 font-display text-lg font-extrabold text-tinta sm:w-auto"
              >
                {textos.hero.demo}
              </a>
            </div>
            <div className="hero-aparicion lg:col-span-5">
              <BalanzaAudio />
            </div>
          </div>
        </section>

        <section className="bg-papel">
          <div className="mx-auto grid max-w-6xl gap-8 px-5 py-16 sm:px-8 sm:py-24 lg:grid-cols-12 lg:gap-12">
            <h2 className="font-display text-3xl font-extrabold leading-tight sm:text-5xl lg:col-span-5">
              {textos.problema.titulo}
            </h2>
            <div className="border-l-4 border-mostaza pl-6 lg:col-span-7">
              <p className="text-lg leading-relaxed text-texto-suave">{textos.problema.descripcion}</p>
            </div>
          </div>
        </section>

        <section className="border-t border-tinta/15 bg-superficie">
          <div className="mx-auto grid max-w-6xl gap-10 px-5 py-16 sm:px-8 sm:py-24 lg:grid-cols-12 lg:gap-12">
            <h2 className="font-display text-3xl font-extrabold leading-tight sm:text-5xl lg:col-span-4">
              {textos.funciones.titulo}
            </h2>
            <ul className="divide-y divide-tinta/15 lg:col-span-8">
              {textos.funciones.items.map((item) => (
                <li
                  key={item.titulo}
                  className="grid gap-2 border-l-2 border-mostaza py-6 pl-4 sm:grid-cols-12 sm:items-baseline sm:gap-6 sm:border-l-0 sm:pl-0"
                >
                  <span className="hidden h-2.5 w-2.5 bg-cartel sm:col-span-1 sm:block" />
                  <h3 className="font-display text-xl font-extrabold sm:col-span-4">{item.titulo}</h3>
                  <p className="text-base leading-relaxed text-texto-suave sm:col-span-7">{item.descripcion}</p>
                </li>
              ))}
            </ul>
          </div>
        </section>

        <section className="bg-papel">
          <div className="mx-auto max-w-6xl px-5 py-16 sm:px-8 sm:py-24">
            <h2 className="font-display text-3xl font-extrabold sm:text-5xl">{textos.comoFunciona.titulo}</h2>
            <ol className="mt-10 grid gap-8 border-t border-tinta/20 pt-8 sm:grid-cols-3 sm:gap-10">
              {textos.comoFunciona.pasos.map((paso, indice) => (
                <li key={paso.titulo}>
                  <span className="font-display text-5xl font-extrabold text-cartel">{indice + 1}</span>
                  <h3 className="mt-3 font-display text-xl font-extrabold">{paso.titulo}</h3>
                  <p className="mt-2 text-base leading-relaxed text-texto-suave">{paso.descripcion}</p>
                </li>
              ))}
            </ol>
          </div>
        </section>

        <section className="bg-cartel text-white">
          <div className="mx-auto flex max-w-6xl flex-col gap-8 px-5 py-16 sm:px-8 sm:py-24 lg:flex-row lg:items-end lg:justify-between">
            <div className="max-w-2xl space-y-4">
              <h2 className="font-display text-3xl font-extrabold leading-tight sm:text-5xl">{textos.contacto.titulo}</h2>
              <p className="text-lg leading-relaxed text-white/90">{textos.contacto.descripcion}</p>
            </div>
            <a
              href={DEMO_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-14 w-full items-center justify-center rounded-full bg-mostaza px-8 font-display text-lg font-extrabold text-tinta lg:w-auto"
            >
              {textos.contacto.demo}
            </a>
          </div>
        </section>
      </main>

      <footer className="bg-tinta text-papel/75">
        <div className="mx-auto flex max-w-6xl flex-col gap-2 px-5 py-10 text-sm sm:flex-row sm:items-center sm:justify-between sm:px-8">
          <div>
            <span className="font-display text-lg font-extrabold text-mostaza">{SITE.nombre}</span>
            <span className="mx-3 text-papel/30">/</span>
            <span>{textos.pie.descripcion}</span>
          </div>
          <span>{textos.pie.derechos}</span>
        </div>
      </footer>
    </div>
  );
}
