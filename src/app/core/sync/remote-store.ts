import { InjectionToken } from '@angular/core';
import { AnswerRecord } from '../models';
import { RemoteSnapshot, RemoteState } from './sync-codec';

/** El otro lado de la sincronización. Hoy lo implementa Firebase; los tests usan uno en memoria. */
export interface RemoteStore {
  uid(): string | null;
  email(): string | null;
  /** Abre el inicio de sesión y devuelve el identificador de la cuenta. */
  signIn(): Promise<string>;
  signOut(): Promise<void>;
  readAll(): Promise<RemoteSnapshot>;
  /** Fusiona estas respuestas en los documentos de sus días, sin pisar las que ya hubiera. */
  writeDays(days: Record<string, Record<string, AnswerRecord>>): Promise<void>;
  /** Sobrescribe el estado (lecciones, marcas y ajustes). */
  writeState(state: RemoteState): Promise<void>;
}

/** Fallo de red: no es un error de la app, se reintenta solo al volver la conexión. */
export class RemoteOfflineError extends Error {
  constructor() {
    super('Sin conexión con el servidor de sincronización');
  }
}

/** Falta rellenar la configuración de Firebase: no es un fallo, la función simplemente no está activada. */
export class RemoteNotConfiguredError extends Error {
  constructor() {
    super('La sincronización todavía no está configurada');
  }
}

/** Fábrica que carga el remoto solo cuando hace falta, para no cargar Firebase en quien no sincroniza. */
export const REMOTE_STORE = new InjectionToken<() => Promise<RemoteStore>>('REMOTE_STORE', {
  factory: () => () => import('./firebase-remote').then((m) => m.createFirebaseRemote()),
});
