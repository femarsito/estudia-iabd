import { Injectable } from '@angular/core';

export interface RunResult {
  ok: boolean;
  output: string;
}

/** Más que esto ejecutando es casi seguro un bucle que no acaba. */
const TIMEOUT_MS = 10_000;
/** Arrancar Python y bajar NumPy o pandas no cuenta como ejecutar, pero tampoco puede esperar para siempre. */
const PREPARE_MS = 120_000;

type WorkerMessage = { id: number } & ({ phase: 'started' } | RunResult);

/**
 * Ejecuta Python en un worker con Pyodide (public/python-worker.mjs), para que un bucle infinito no congele la app:
 * si tarda demasiado, se para el worker y la siguiente ejecución crea otro.
 * El worker avisa con `phase: 'started'` cuando ya tiene Python y paquetes; desde ahí cuentan los 10 s.
 */
@Injectable({ providedIn: 'root' })
export class PythonRunner {
  private worker: Worker | null = null;
  private seq = 0;

  /** `onStart` avisa cuando Python ya está listo y el código empieza a correr. */
  run(code: string, onStart?: () => void): Promise<RunResult> {
    this.worker ??= new Worker(new URL('python-worker.mjs', document.baseURI), { type: 'module' });
    const worker = this.worker;
    const id = ++this.seq;
    return new Promise<RunResult>((resolve) => {
      let timer: ReturnType<typeof setTimeout>;
      const stopAfter = (ms: number, output: string) => {
        clearTimeout(timer);
        timer = setTimeout(() => {
          worker.terminate();
          if (this.worker === worker) this.worker = null;
          finish({ ok: false, output });
        }, ms);
      };
      const finish = (r: RunResult) => {
        clearTimeout(timer);
        worker.removeEventListener('message', onMessage);
        resolve(r);
      };
      const onMessage = ({ data }: MessageEvent<WorkerMessage>) => {
        if (data.id !== id) return;
        if ('phase' in data) {
          stopAfter(TIMEOUT_MS, 'Se ha parado tras 10 segundos. ¿Hay un bucle que no termina nunca?');
          onStart?.();
        } else finish({ ok: data.ok, output: data.output });
      };
      stopAfter(PREPARE_MS, 'No se ha podido preparar Python. Revisa la conexión y vuelve a probar.');
      worker.addEventListener('message', onMessage);
      worker.postMessage({ id, code });
    });
  }
}
