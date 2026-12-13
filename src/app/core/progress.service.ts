import { DestroyRef, Injectable, inject, signal } from '@angular/core';
import { Progress, QuestionState, Settings } from './models';
import { emptyProgress, mergeProgress, parseProgress, serializeProgress } from './progress-codec';
import { computeStates } from './leitner';

export const STORAGE_KEY = 'estudia-iabd:progress';

const BROKEN_DATA_MSG =
  'Tu progreso guardado estaba dañado y se ha empezado de cero. Hay una copia del dato roto por si se puede recuperar.';
const BLOCKED_MSG = 'Este navegador no deja guardar datos: tu progreso se perderá al cerrar la app.';
const NO_SPACE_MSG = 'No queda espacio para guardar el progreso en este dispositivo. Exporta una copia desde Ajustes.';

@Injectable({ providedIn: 'root' })
export class ProgressService {
  readonly loadError = signal<string | null>(null);
  /** Si no se pudo guardar copia del dato roto, no se escribe encima para no perderlo. */
  private readOnly = false;
  readonly progress = signal<Progress>(this.load());

  constructor() {
    // Con dos pestañas (o la app instalada y el navegador) abiertas, lo que guarda una aparece en la otra.
    const onStorage = (e: StorageEvent) => {
      if (e.key !== STORAGE_KEY || !e.newValue) return;
      const incoming = parseProgress(e.newValue);
      if (incoming) this.progress.update((p) => mergeProgress(p, incoming));
    };
    window.addEventListener('storage', onStorage);
    inject(DestroyRef).onDestroy(() => window.removeEventListener('storage', onStorage));
  }

  recordAnswer(q: string, ok: boolean, ms: number): void {
    this.update((p) => ({ ...p, answers: [...p.answers, { q, ok, at: Date.now(), ms }] }));
  }

  completeLesson(lessonId: string): void {
    if (this.progress().lessonsDone[lessonId]) return;
    this.update((p) => ({ ...p, lessonsDone: { ...p.lessonsDone, [lessonId]: Date.now() } }));
  }

  setPlanMark(key: string, done: boolean): void {
    this.update((p) => ({ ...p, plan: { ...p.plan, [key]: { done, at: Date.now() } } }));
  }

  flagQuestion(q: string, note?: string): void {
    this.update((p) => ({ ...p, flags: { ...p.flags, [q]: { at: Date.now(), note } } }));
  }

  updateSettings(s: Partial<Settings>): void {
    this.update((p) => ({ ...p, settings: { ...p.settings, ...s }, settingsAt: Date.now() }));
  }

  exportFile(): Blob {
    return new Blob([serializeProgress(this.progress())], { type: 'application/json' });
  }

  importText(text: string): 'ok' | 'invalid' {
    const incoming = parseProgress(text);
    if (!incoming) return 'invalid';
    this.mergeIn(incoming);
    return 'ok';
  }

  /** Suma el progreso de otro dispositivo (archivo importado o copia remota) a lo local sin perder nada. */
  mergeIn(incoming: Progress): void {
    this.update((p) => mergeProgress(p, incoming));
  }

  states(validIds: Set<string>): Map<string, QuestionState> {
    return computeStates(this.progress().answers, validIds);
  }

  private update(fn: (p: Progress) => Progress): void {
    const next = fn(this.withStored(this.progress()));
    this.progress.set(next);
    if (this.readOnly) return;
    try {
      localStorage.setItem(STORAGE_KEY, serializeProgress(next));
      this.loadError.set(null);
    } catch {
      // Sin espacio o almacenamiento bloqueado: se sigue en memoria y se avisa.
      this.loadError.set(NO_SPACE_MSG);
    }
  }

  /** Antes de guardar se suma lo que haya en el almacenamiento: otra pestaña pudo escribir desde que se leyó. */
  private withStored(current: Progress): Progress {
    if (this.readOnly) return current;
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      const stored = raw === null ? null : parseProgress(raw);
      return stored ? mergeProgress(current, stored) : current;
    } catch {
      return current; // almacenamiento bloqueado: se sigue con lo que hay en memoria
    }
  }

  private load(): Progress {
    let raw: string | null;
    try {
      raw = localStorage.getItem(STORAGE_KEY);
    } catch {
      this.readOnly = true;
      this.loadError.set(BLOCKED_MSG);
      return emptyProgress();
    }
    if (raw === null) return emptyProgress();
    const parsed = parseProgress(raw);
    if (parsed) return parsed;
    try {
      localStorage.setItem(`${STORAGE_KEY}:roto:${new Date().toISOString()}`, raw);
      localStorage.setItem(STORAGE_KEY, serializeProgress(emptyProgress()));
      this.loadError.set(BROKEN_DATA_MSG);
    } catch {
      // Sin espacio ni para la copia: se trabaja en memoria y el dato roto se queda donde está.
      this.readOnly = true;
      this.loadError.set(NO_SPACE_MSG);
    }
    return emptyProgress();
  }
}
