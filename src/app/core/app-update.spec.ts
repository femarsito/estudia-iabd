import { DOCUMENT } from '@angular/common';
import { TestBed } from '@angular/core/testing';
import { SwUpdate } from '@angular/service-worker';
import { Subject } from 'rxjs';
import { AppUpdate } from './app-update';

function setup(options: { enabled?: boolean; pathname?: string } = {}) {
  const versionUpdates = new Subject<{ type: string }>();
  const unrecoverable = new Subject<unknown>();
  const sw = { isEnabled: options.enabled ?? true, versionUpdates, unrecoverable, checkForUpdate: vi.fn(() => Promise.resolve(false)) };
  const listeners: Record<string, () => void> = {};
  const doc = {
    location: { pathname: options.pathname ?? '/estudia-iabd/', reload: vi.fn() },
    visibilityState: 'visible',
    addEventListener: (type: string, fn: () => void) => (listeners[type] = fn),
  };
  TestBed.configureTestingModule({
    providers: [
      { provide: SwUpdate, useValue: sw },
      { provide: DOCUMENT, useValue: doc },
    ],
  });
  const update = TestBed.inject(AppUpdate);
  update.start();
  return { update, sw, doc, versionUpdates, unrecoverable, listeners };
}

describe('AppUpdate', () => {
  beforeEach(() => TestBed.resetTestingModule());

  it('recarga en cuanto hay una versión nueva lista', () => {
    const { doc, versionUpdates } = setup();
    versionUpdates.next({ type: 'VERSION_READY' });
    expect(doc.location.reload).toHaveBeenCalledTimes(1);
  });

  it('otros avisos de versión no recargan', () => {
    const { doc, versionUpdates } = setup();
    versionUpdates.next({ type: 'VERSION_DETECTED' });
    expect(doc.location.reload).not.toHaveBeenCalled();
  });

  it('en mitad de un test espera y recarga al salir de él, una sola vez', () => {
    const { update, doc, versionUpdates } = setup({ pathname: '/estudia-iabd/quiz/practice/saa-ud01-l02' });
    versionUpdates.next({ type: 'VERSION_READY' });
    expect(doc.location.reload).not.toHaveBeenCalled();
    update.navigated('/quiz/practice/saa-ud01-l02');
    expect(doc.location.reload).not.toHaveBeenCalled();
    update.navigated('/resultado');
    update.navigated('/');
    expect(doc.location.reload).toHaveBeenCalledTimes(1);
  });

  it('sin versión pendiente, navegar no recarga', () => {
    const { update, doc } = setup();
    update.navigated('/modulos');
    expect(doc.location.reload).not.toHaveBeenCalled();
  });

  it('al volver a primer plano comprueba si hay versión nueva', () => {
    const { sw, listeners } = setup();
    listeners['visibilitychange']();
    expect(sw.checkForUpdate).toHaveBeenCalledTimes(1);
  });

  it('si la comprobación falla sin conexión, no rompe nada', async () => {
    const { sw, listeners } = setup();
    sw.checkForUpdate.mockRejectedValueOnce(new Error('sin red'));
    expect(() => listeners['visibilitychange']()).not.toThrow();
    await Promise.resolve();
  });

  it('si el service worker queda en un estado irrecuperable, recarga', () => {
    const { doc, unrecoverable } = setup();
    unrecoverable.next({ reason: 'hash mismatch' });
    expect(doc.location.reload).toHaveBeenCalledTimes(1);
  });

  it('con el service worker desactivado no hace nada', () => {
    const { sw, listeners } = setup({ enabled: false });
    expect(listeners['visibilitychange']).toBeUndefined();
    expect(sw.checkForUpdate).not.toHaveBeenCalled();
  });
});
