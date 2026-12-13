import { AnswerRecord, Progress, Settings } from '../models';
import { emptyProgress } from '../progress-codec';
import { localDay } from '../dates';

/** Todo lo que no son respuestas: va en un solo documento pequeño. */
export interface RemoteState {
  lessonsDone: Record<string, number>;
  flags: Progress['flags'];
  settings: Settings;
  settingsAt: number;
  plan?: Progress['plan'];
}

/** Cómo se guarda el progreso arriba: un documento por día con sus respuestas, y el estado aparte. */
export interface RemoteSnapshot {
  answersByDay: Record<string, Record<string, AnswerRecord>>;
  state: RemoteState | null;
}

/** Lo último que se sabe subido, para calcular qué falta sin volver a descargarlo todo. */
export interface SyncMarks {
  dayCounts: Record<string, number>;
  stateJson: string | null;
}

export const answerKey = (a: AnswerRecord) => `${a.q}|${a.at}`;

export function toRemote(p: Progress): RemoteSnapshot {
  const answersByDay: RemoteSnapshot['answersByDay'] = {};
  for (const a of p.answers) {
    const day = localDay(a.at);
    (answersByDay[day] ??= {})[answerKey(a)] = a;
  }
  // Firestore rechaza los campos con valor undefined: las marcas sin nota se guardan sin el campo.
  const flags = Object.fromEntries(
    Object.entries(p.flags).map(([id, f]) => [id, f.note === undefined ? { at: f.at } : { at: f.at, note: f.note }]),
  );
  const state: RemoteState = { lessonsDone: p.lessonsDone, flags, settings: p.settings, settingsAt: p.settingsAt ?? 0 };
  if (p.plan) state.plan = p.plan;
  return { answersByDay, state };
}

export function fromRemote(s: RemoteSnapshot): Progress {
  const answers = Object.values(s.answersByDay).flatMap((day) => Object.values(day)).sort((x, y) => x.at - y.at);
  // Los días se suben antes que el estado: si se cortó entre medias, las respuestas siguen valiendo.
  if (!s.state) return { ...emptyProgress(), answers };
  const progress: Progress = { version: 1, answers, lessonsDone: s.state.lessonsDone, flags: s.state.flags, settings: s.state.settings };
  if (s.state.plan) progress.plan = s.state.plan;
  return s.state.settingsAt > 0 ? { ...progress, settingsAt: s.state.settingsAt } : progress;
}

export function marksOf(s: RemoteSnapshot): SyncMarks {
  return {
    dayCounts: Object.fromEntries(Object.entries(s.answersByDay).map(([day, answers]) => [day, Object.keys(answers).length])),
    stateJson: s.state ? stableJson(s.state) : null,
  };
}

/** Qué hay que subir: los días con más respuestas de las que ya constan y el estado si cambió. */
export function pending(local: RemoteSnapshot, marks: SyncMarks): { days: string[]; state: boolean } {
  const days = Object.entries(local.answersByDay)
    .filter(([day, answers]) => Object.keys(answers).length > (marks.dayCounts[day] ?? 0))
    .map(([day]) => day);
  return { days, state: local.state !== null && stableJson(local.state) !== marks.stateJson };
}

/** JSON con las claves ordenadas, para que el mismo dato dé siempre el mismo texto. */
function stableJson(v: unknown): string {
  if (Array.isArray(v)) return `[${v.map(stableJson).join(',')}]`;
  if (v !== null && typeof v === 'object') {
    const entries = Object.entries(v as Record<string, unknown>).filter(([, val]) => val !== undefined);
    return `{${entries.sort(([a], [b]) => (a < b ? -1 : 1)).map(([k, val]) => `${JSON.stringify(k)}:${stableJson(val)}`).join(',')}}`;
  }
  return JSON.stringify(v);
}
