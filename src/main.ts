export const ENGINE_VERSION = '0.1.0';

function bootstrap(): void {
  const root = document.getElementById('app');
  if (!root) return;

  root.innerHTML = `
    <main style="display:grid;place-items:center;min-height:100vh;text-align:center;padding:2rem;">
      <div>
        <h1 style="margin:0 0 0.5rem;font-size:2rem;letter-spacing:0.06em;">SIMPLE MAGIC</h1>
        <p style="margin:0;opacity:0.75;">Core Engine v${ENGINE_VERSION} — Phase 1.1 Ready</p>
      </div>
    </main>
  `;
}

if (typeof document !== 'undefined') {
  bootstrap();
}
