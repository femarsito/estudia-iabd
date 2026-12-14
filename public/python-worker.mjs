// Worker de «Pruébalo»: ejecuta Python con Pyodide fuera del hilo de la página.
// El núcleo se sirve desde la app (/pyodide/); NumPy y pandas se bajan del CDN de Pyodide la primera vez.
import { loadPyodide } from './pyodide/pyodide.mjs';

const VERSION = '314.0.8';
let ready;

// Como en un cuaderno: si la última línea es una expresión, devuelve su repr (True, 'hola'…) calculado en Python.
const CELL = `
from pyodide.code import eval_code_async
async def _run_cell(src, g):
    v = await eval_code_async(src, g)
    return None if v is None else repr(v)
_run_cell`;

function boot() {
  ready ??= loadPyodide({
    indexURL: new URL('./pyodide/', import.meta.url).href,
    packageBaseUrl: `https://cdn.jsdelivr.net/pyodide/v${VERSION}/full/`,
  })
    .then((py) => ({ py, runCell: py.runPython(CELL) }))
    // Si la primera carga falla (sin red), la siguiente ejecución lo vuelve a intentar.
    .catch((e) => {
      ready = undefined;
      throw e;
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

// Se recoge la salida byte a byte (modo write): el modo batched se guardaba la última línea si no acababa en salto,
// y con print(x, end=" ") no salía nada.
const decoder = new TextDecoder();

self.onmessage = async ({ data: { id, code } }) => {
  let out = '';
  let py;
  try {
    const booted = await boot();
    py = booted.py;
    const { runCell } = booted;
    const write = (buf) => {
      out += decoder.decode(buf, { stream: true });
      return buf.length;
    };
    py.setStdout({ write });
    py.setStderr({ write });
    py.setStdin({ error: true });
    await py.loadPackagesFromImports(code, { messageCallback: () => {}, errorCallback: () => {} });
    // Importar pandas tarda más de 10 s la primera vez: se hace aquí, antes de contar. Si falla, ya lo dirá el código.
    for (const name of py.pyodide_py.code.find_imports(code).toJs()) {
      try {
        py.pyimport(name);
      } catch {}
    }
    // Desde aquí cuenta el límite de tiempo: lo de antes es descargar y arrancar.
    self.postMessage({ id, phase: 'started' });
    const globals = py.globals.get('dict')();
    try {
      const value = await runCell(code, globals);
      py.runPython('import sys; sys.stdout.flush(); sys.stderr.flush()');
      // Como en Colab, el valor de la última línea va en una línea aparte.
      if (value !== undefined && value !== null) out += (out && !out.endsWith('\n') ? '\n' : '') + value + '\n';
    } finally {
      globals.destroy();
    }
    self.postMessage({ id, ok: true, output: out });
  } catch (e) {
    try {
      py?.runPython('import sys; sys.stdout.flush(); sys.stderr.flush()');
    } catch {}
    let msg = e?.type || String(e).includes('Traceback') ? shortError(e.message ?? e) : `No se ha podido ejecutar: ${e?.message ?? e}`;
    // Aquí no hay teclado para input(): se explica en vez del OSError que da Pyodide.
    if (/\binput\s*\(/.test(code) && msg.includes('I/O error')) msg = 'input() no funciona aquí: escribe el valor directamente, por ejemplo nombre = "Ana".';
    self.postMessage({ id, ok: false, output: out + (out && !out.endsWith('\n') ? '\n' : '') + msg });
  }
};
