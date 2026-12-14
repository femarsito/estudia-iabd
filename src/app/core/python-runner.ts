import { Injectable } from '@angular/core';

export interface RunResult {
  ok: boolean;
  output: string;
}

/** Más que esto es casi seguro un bucle que no acaba. */
const TIMEOUT_MS = 10_000;
/** La primera ejecución de cada worker también descarga y arranca Python. */
const FIRST_RUN_EXTRA_MS = 60_000;

/**
 * Ejecuta Python en un worker con Pyodide (public/python-worker.mjs), para que un bucle infinito no congele la app:
 * si tarda demasiado, se para el worker y la siguiente ejecución crea otro.
 */
@Injectable({ providedIn: 'root' })
export class PythonRunner {
  private worker: Worker | null = null;
  private warm = false;
  private seq = 0;

  run(code: string): Promise<RunResult> {
    if (!this.worker) {
      this.worker = new Worker(new URL('python-worker.mjs', document.baseURI), { type: 'module' });
      this.warm = false;
    }
    const worker = this.worker;
    const id = ++this.seq;
    return new Promise<RunResult>((resolve) => {
      const finish = (r: RunResult) => {
        clearTimeout(timer);
        worker.removeEventListener('message', onMessage);
        resolve(r);
      };
      const onMessage = (e: MessageEvent<{ id: number } & RunResult>) => {
        if (e.data.id !== id) return;
        this.warm = true;
        finish({ ok: e.data.ok, output: e.data.output });
      };
      const timer = setTimeout(() => {
        worker.terminate();
        if (this.worker === worker) this.worker = null;
        finish({ ok: false, output: 'Se ha parado tras 10 segundos. ¿Hay un bucle que no termina nunca?' });
      }, TIMEOUT_MS + (this.warm ? 0 : FIRST_RUN_EXTRA_MS));
      worker.addEventListener('message', onMessage);
      worker.postMessage({ id, code });
    });
  }
}
