import { useEffect, useState } from 'react';

export default function App() {
  const [health, setHealth] = useState(null);
  const [error, setError] = useState(null);

  useEffect(() => {
    let active = true;

    fetch('/api/health')
      .then((response) => {
        if (!response.ok) {
          throw new Error(`HTTP ${response.status}`);
        }
        return response.json();
      })
      .then((data) => {
        if (active) {
          setHealth(data);
        }
      })
      .catch((err) => {
        if (active) {
          setError(err.message);
        }
      });

    return () => {
      active = false;
    };
  }, []);

  const ok = health?.status === 'ok' && health?.database === 'ok';

  return (
    <main className="min-h-screen bg-slate-100 flex items-center justify-center p-6">
      <div className="bg-white rounded-xl shadow-md p-8 max-w-md w-full text-center space-y-4">
        <h1 className="text-3xl font-bold text-slate-900">polleriabit</h1>
        <p className="text-slate-600">Infraestructura base</p>
        <div className="inline-flex items-center gap-2 px-4 py-2 rounded-full font-medium bg-slate-100">
          <span className={`h-3 w-3 rounded-full ${ok ? 'bg-green-500' : 'bg-red-500'}`} />
          <span className="text-slate-800">
            {ok
              ? 'MySQL conectado'
              : error
                ? `Error: ${error}`
                : health?.message || 'Verificando conexión...'}
          </span>
        </div>
      </div>
    </main>
  );
}
