import { DOCUMENT } from '@angular/common';
import { Injectable, inject } from '@angular/core';
import { SwUpdate } from '@angular/service-worker';

const inQuiz = (path: string) => path.includes('/quiz/');

/**
 * Mantiene la app al día. Una PWA instalada puede pasar días abierta en segundo plano y Angular solo busca versión
 * nueva al arrancar, así que también se comprueba cada vez que se vuelve a ella. La versión nueva se aplica al
 * momento, salvo en mitad de un test: ahí se espera a salir de él.
 */
@Injectable({ providedIn: 'root' })
export class AppUpdate {
  private readonly sw = inject(SwUpdate, { optional: true });
  private readonly doc = inject(DOCUMENT);
  private waiting = false;

  start(): void {
    const sw = this.sw;
    if (!sw?.isEnabled) return;
    sw.versionUpdates.subscribe((e) => {
      if (e.type !== 'VERSION_READY') return;
      if (inQuiz(this.doc.location.pathname)) this.waiting = true;
      else this.doc.location.reload();
    });
    sw.unrecoverable.subscribe(() => this.doc.location.reload());
    this.doc.addEventListener('visibilitychange', () => {
      // Sin conexión la comprobación falla y no pasa nada: se repite la próxima vez que se abra.
      if (this.doc.visibilityState === 'visible') sw.checkForUpdate().catch(() => false);
    });
  }

  /** La app avisa de cada cambio de pantalla; al salir del test se aplica la versión que estaba esperando. */
  navigated(url: string): void {
    if (!this.waiting || inQuiz(url)) return;
    this.waiting = false;
    this.doc.location.reload();
  }
}
