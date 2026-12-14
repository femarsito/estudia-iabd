// Worker de «Pruébalo»: ejecuta Python con Pyodide fuera del hilo de la página.
// El núcleo se sirve desde la app (/pyodide/); NumPy y pandas se bajan del CDN de Pyodide la primera vez.
import { loadPyodide } from './pyodide/pyodide.mjs';

const VERSION = '314.0.8';
let ready;

function boot() {
  ready ??= loadPyodide({
    indexURL: new URL('./pyodide/', import.meta.url).href,
    packageBaseUrl: `https://cdn.jsdelivr.net/pyodide/v${VERSION}/full/`,
  });
  return ready;
}

/** De un traceback de Python se queda con lo útil: la última línea (tipo de error y mensaje) y la línea del código. */
function shortError(text) {
  const lines = String(text).trim().split('\n');
  const where = lines.filter((l) => l.includes('File "<exec>"')).at(-1)?.match(/line (\d+)/)?.[1];
  const last = lines.at(-1);
  return where ? `${last}\n(en la línea ${where})` : last;
}

self.onmessage = async ({ data: { id, code } }) => {
  let out = '';
  try {
    const py = await boot();
    py.setStdout({ batched: (s) => (out += s + '\n') });
    py.setStderr({ batched: (s) => (out += s + '\n') });
    py.setStdin({ error: true });
    await py.loadPackagesFromImports(code, { messageCallback: () => {}, errorCallback: () => {} });
    const globals = py.globals.get('dict')();
    try {
      const value = await py.runPythonAsync(code, { globals });
      // Como en un cuaderno: si la última línea es una expresión, se enseña su valor.
      if (value !== undefined && value !== null) out += String(value?.toString?.() ?? value) + '\n';
      value?.destroy?.();
    } finally {
      globals.destroy();
    }
    self.postMessage({ id, ok: true, output: out });
  } catch (e) {
    let msg = e?.type || String(e).includes('Traceback') ? shortError(e.message ?? e) : `No se ha podido ejecutar: ${e?.message ?? e}`;
    // Aquí no hay teclado para input(): se explica en vez del OSError que da Pyodide.
    if (/\binput\s*\(/.test(code) && msg.includes('I/O error')) msg = 'input() no funciona aquí: escribe el valor directamente, por ejemplo nombre = "Ana".';
    self.postMessage({ id, ok: false, output: out + msg });
  }
};
