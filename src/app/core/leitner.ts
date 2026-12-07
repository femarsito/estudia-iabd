import { AnswerRecord, QuestionState } from './models';
import { addDays, localDay } from './dates';

/** Días hasta el siguiente repaso según la caja (índice = caja - 1). */
export const INTERVALS = [1, 2, 4, 8, 16];

/** Recorre el registro de respuestas en orden y calcula la caja de cada pregunta que siga existiendo. */
export function computeStates(answers: AnswerRecord[], validIds: Set<string>): Map<string, QuestionState> {
  const states = new Map<string, QuestionState>();
  const sorted = answers.filter((a) => validIds.has(a.q)).sort((a, b) => a.at - b.at);
  for (const a of sorted) {
    const prev = states.get(a.q);
    // Un acierto antes de que toque repasar no sube la caja: si no, repetir la práctica el mismo día «dominaría» la pregunta.
    if (a.ok && prev && localDay(a.at) < prev.due) {
      states.set(a.q, { ...prev, lastAt: a.at, lastOk: true });
      continue;
    }
    const box = (a.ok ? Math.min(5, (prev?.box ?? 0) + 1) : 1) as QuestionState['box'];
    states.set(a.q, { box, due: addDays(localDay(a.at), INTERVALS[box - 1]), lastAt: a.at, lastOk: a.ok });
  }
  return states;
}

/** Preguntas cuya última respuesta fue un fallo: se pueden repasar cuando quieras, sin esperar al día que les toca. */
export function missedIds(states: Map<string, QuestionState>): string[] {
  return [...states].filter(([, s]) => !s.lastOk).map(([id]) => id);
}

/** Preguntas que tocan hoy: primero las falladas y después las que vencieron antes. */
export function reviewQueue(states: Map<string, QuestionState>, today: string, max = 15): string[] {
  return [...states]
    .filter(([, s]) => s.due <= today)
    .sort(([, a], [, b]) => Number(a.lastOk) - Number(b.lastOk) || a.due.localeCompare(b.due))
    .slice(0, max)
    .map(([id]) => id);
}
