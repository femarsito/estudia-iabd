import { Injectable, effect, inject, signal } from '@angular/core';
import { Progress } from '../models';
import { ProgressService } from '../progress.service';
import { firebaseConfig, isConfigured } from './firebase-config';
import { REMOTE_STORE, RemoteNotConfiguredError, RemoteOfflineError, RemoteStore } from './remote-store';
import { SyncMarks, fromRemote, marksOf, pending, toRemote, RemoteSnapshot } from './sync-codec';

export type SyncStatus = 'off' | 'idle' | 'syncing' | 'offline' | 'error';

const SYNC_KEY = 'estudia-iabd:sync';
const DEBOUNCE_MS = 3000;
const NO_MARKS: SyncMarks = { dayCounts: {}, stateJson: null };

/** Con qué cuenta está unido el progreso de este dispositivo y qué se sabe ya subido. */
interface SavedSync {
  uid: string;
  active: boolean;
  marks: SyncMarks;
  at: number | null;
}

function readSaved(): SavedSync | null {
  try {
    const data = JSON.parse(localStorage.getItem(SYNC_KEY) ?? 'null');
    const valid = data && typeof data.uid === 'string' && typeof data.active === 'boolean' && typeof data.marks?.dayCounts === 'object';
    return valid ? (data as SavedSync) : null;
  } catch {
    return null;
  }
}

function writeSaved(saved: SavedSync): void {
  try {
    localStorage.setItem(SYNC_KEY, JSON.stringify(saved));
  } catch {
    // Si no se puede anotar, la siguiente sincronización vuelve a subir lo pendiente: es seguro.
  }
}

/** Qué decirle a la persona cuando falla la ventana de Google; el código del fallo ayuda a saber qué pasó. */
function signInMessage(error: unknown): string {
  const code = (error as { code?: string } | null)?.code;
  if (code === 'auth/popup-blocked') return 'El navegador ha bloqueado la ventana de Google. Permite las ventanas emergentes para esta web y vuelve a pulsar.';
  if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') return 'Has cerrado la ventana de Google antes de terminar. Vuelve a pulsar para intentarlo.';
  return `No se pudo iniciar sesión con Google${code ? ` (${code})` : ''}.`;
}

const hasProgress = (p: Progress) => p.answers.length > 0 || Object.keys(p.lessonsDone).length > 0 || Object.keys(p.flags).length > 0 || Object.keys(p.plan ?? {}).length > 0;

/**
 * Une el progreso de este dispositivo con la copia de la nube. El progreso local sigue siendo el que usa la app;
 * la nube se mezcla con `mergeProgress`, que nunca pierde nada porque las respuestas solo se añaden.
 */
@Injectable({ providedIn: 'root' })
export class SyncService {
  private readonly progress = inject(ProgressService);
  private readonly factory = inject(REMOTE_STORE);
  private remote: RemoteStore | null = null;
  private saved: SavedSync | null = readSaved();
  private busy: Promise<void> = Promise.resolve();
  private timer: ReturnType<typeof setTimeout> | undefined;
  private started = false;

  /** Falso mientras no se rellene `firebase-config.ts`: entonces Ajustes no enseña nada de sincronizar. */
  readonly available = isConfigured(firebaseConfig);
  readonly status = signal<SyncStatus>(this.saved?.active ? 'idle' : 'off');
  readonly lastSyncAt = signal<number | null>(this.saved?.at ?? null);
  readonly account = signal<string | null>(null);
  readonly message = signal<string | null>(null);

  constructor() {
    effect(() => {
      this.progress.progress();
      if (this.saved?.active) this.scheduleUpload();
    });
  }

  /**
   * Carga Firebase antes de que se pulse «Sincronizar»: si se descarga después del toque, el móvil da por pasado el gesto
   * del usuario y bloquea la ventana de Google sin avisar.
   */
  prepare(): void {
    if (this.available && !this.remote) void this.load().catch(() => undefined);
  }

  /** Se llama al abrir la app: si ya había sesión, sincroniza; si no, no carga nada. */
  start(): void {
    if (this.started) return;
    this.started = true;
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') void this.syncNow();
    });
    window.addEventListener('online', () => void this.syncNow());
    void this.syncNow();
  }

  async signIn(joinOtherAccount = false): Promise<'ok' | 'other-account' | 'error'> {
    let uid: string;
    try {
      this.remote = await this.load();
      uid = await this.remote.signIn();
    } catch (e) {
      this.message.set(e instanceof RemoteNotConfiguredError ? e.message + '.' : signInMessage(e));
      return 'error';
    }
    const known = this.saved;
    const sameAccount = known?.uid === uid;
    if (known && !sameAccount && hasProgress(this.progress.progress()) && !joinOtherAccount) {
      await this.remote.signOut().catch(() => undefined); // si falla, no pasa nada: no se ha unido nada
      this.remote = null;
      return 'other-account';
    }
    this.saved = { uid, active: true, marks: sameAccount ? known.marks : NO_MARKS, at: sameAccount ? known.at : null };
    writeSaved(this.saved);
    this.account.set(this.remote.email());
    this.status.set('idle');
    this.message.set(null);
    await this.syncNow();
    return 'ok';
  }

  async signOut(): Promise<void> {
    clearTimeout(this.timer);
    try {
      await (await this.load()).signOut();
    } catch {
      // Sin conexión o sin SDK: lo local ya no se sincroniza; la sesión de Firebase caduca sola.
    }
    this.remote = null;
    if (this.saved) {
      this.saved = { ...this.saved, active: false };
      writeSaved(this.saved);
    }
    this.account.set(null);
    this.message.set(null);
    this.status.set('off');
  }

  /** Baja lo que haya en la nube, lo une con lo local y sube lo que falte. */
  syncNow(): Promise<void> {
    return this.exclusive(() => this.download());
  }

  private exclusive(task: () => Promise<void>): Promise<void> {
    const run = this.busy.then(task);
    this.busy = run.catch(() => undefined);
    return run;
  }

  private async download(): Promise<void> {
    if (!this.saved?.active) return;
    this.status.set('syncing');
    try {
      const remote = await this.load();
      const snapshot = await remote.readAll();
      this.progress.mergeIn(fromRemote(snapshot));
      this.account.set(remote.email());
      await this.upload(remote, marksOf(snapshot));
      this.done();
    } catch (e) {
      this.fail(e);
    }
  }

  /** Sube lo nuevo sin volver a descargar todo: se compara con lo último que se sabe subido. */
  private async uploadChanges(): Promise<void> {
    if (!this.saved?.active) return;
    const todo = pending(toRemote(this.progress.progress()), this.saved.marks);
    if (todo.days.length === 0 && !todo.state) return;
    try {
      await this.upload(await this.load(), this.saved.marks);
      this.done();
    } catch (e) {
      this.fail(e);
    }
  }

  private async upload(remote: RemoteStore, known: SyncMarks): Promise<void> {
    const local = toRemote(this.progress.progress());
    const todo = pending(local, known);
    if (todo.days.length > 0) await remote.writeDays(Object.fromEntries(todo.days.map((day) => [day, local.answersByDay[day]])));
    if (todo.state && local.state) await remote.writeState(local.state);
    this.remember(marksOf(local));
  }

  private scheduleUpload(): void {
    clearTimeout(this.timer);
    this.timer = setTimeout(() => void this.exclusive(() => this.uploadChanges()), DEBOUNCE_MS);
  }

  private async load(): Promise<RemoteStore> {
    return (this.remote ??= await this.factory());
  }

  private remember(marks: SyncMarks): void {
    if (!this.saved) return;
    this.saved = { ...this.saved, marks };
    writeSaved(this.saved);
  }

  private done(): void {
    if (!this.saved) return;
    this.saved = { ...this.saved, at: Date.now() };
    writeSaved(this.saved);
    this.lastSyncAt.set(this.saved.at);
    this.message.set(null);
    this.status.set('idle');
  }

  private fail(error: unknown): void {
    const offline = error instanceof RemoteOfflineError || (typeof navigator !== 'undefined' && navigator.onLine === false);
    this.status.set(offline ? 'offline' : 'error');
    this.message.set(offline ? 'Sin conexión: lo que hagas se subirá al volver.' : 'No se pudo sincronizar. Se reintentará.');
  }
}
