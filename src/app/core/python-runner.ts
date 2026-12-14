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
 * Las ejecuciones van en cola: dos a la vez en el mismo worker mezclarían sus print y un corte mataría a las dos.
 */
@Injectable({ providedIn: 'root' })
export class PythonRunner {
  private worker: Worker | null = null;
  private seq = 0;
  private queue: Promise<unknown> = Promise.resolve();

  /** `onStart` avisa cuando Python ya está listo y el código empieza a correr. */
  run(code: string, onStart?: () => void): Promise<RunResult> {
    const next = this.queue.then(() => this.runNow(code, onStart));
    this.queue = next;
    return next;
  }

  private runNow(code: string, onStart?: () => void): Promise<RunResult> {
    return new Promise<RunResult>((resolve) => {
      let worker: Worker;
      try {
        worker = this.worker ??= new Worker(new URL('python-worker.mjs', document.baseURI), { type: 'module' });
      } catch {
        resolve({ ok: false, output: 'Este navegador no puede ejecutar Python aquí.' });
        return;
      }
      const id = ++this.seq;
      let timer: ReturnType<typeof setTimeout>;
      const kill = () => {
        worker.terminate();
        if (this.worker === worker) this.worker = null;
      };
      const stopAfter = (ms: number, output: string) => {
        clearTimeout(timer);
        timer = setTimeout(() => {
          kill();
          finish({ ok: false, output });
        }, ms);
      };
      const finish = (r: RunResult) => {
        clearTimeout(timer);
        worker.removeEventListener('message', onMessage);
        worker.removeEventListener('error', onError);
        resolve(r);
      };
      const onMessage = ({ data }: MessageEvent<WorkerMessage>) => {
        if (data.id !== id) return;
        if ('phase' in data) {
          stopAfter(TIMEOUT_MS, 'Se ha parado tras 10 segundos. ¿Hay un bucle que no termina nunca?');
          onStart?.();
        } else finish({ ok: data.ok, output: data.output });
      };
      const onError = () => {
        kill();
        finish({ ok: false, output: 'No se ha podido cargar Python. Revisa la conexión y vuelve a probar.' });
      };
      stopAfter(PREPARE_MS, 'No se ha podido preparar Python. Revisa la conexión y vuelve a probar: lo ya descargado no se baja otra vez.');
      worker.addEventListener('message', onMessage);
      worker.addEventListener('error', onError);
      worker.postMessage({ id, code });
    });
  }
}
