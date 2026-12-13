import { AnswerRecord, Progress, QuestionState } from './models';
import { addDays, localDay } from './dates';

const MAX_MS_PER_ANSWER = 120_000;

export const planDone = (p: Progress, key: string) => !!p.plan?.[key]?.done;

/** Las claves `plan:` de `lessonsDone` son de la primera versión del plan, que no se podía desmarcar: ya no cuentan. */
export function xp(p: Progress): number {
  const lessons = Object.keys(p.lessonsDone).filter((k) => !k.startsWith('plan:')).length;
  const plan = Object.values(p.plan ?? {}).filter((m) => m.done).length;
  return p.answers.filter((a) => a.ok).length * 10 + (lessons + plan) * 20;
}

export function minutesByDay(answers: AnswerRecord[]): Map<string, number> {
  const byDay = new Map<string, number>();
  for (const a of answers) {
    const day = localDay(a.at);
    byDay.set(day, (byDay.get(day) ?? 0) + Math.min(a.ms, MAX_MS_PER_ANSWER) / 60_000);
  }
  return byDay;
}

/** Días seguidos con la meta cumplida, acabando hoy (o ayer si hoy aún no se ha llegado). */
export function streak(answers: AnswerRecord[], goalMinutes: number, today: string): number {
  const byDay = minutesByDay(answers);
  const met = (day: string) => (byDay.get(day) ?? 0) >= goalMinutes;
  let day = met(today) ? today : addDays(today, -1);
  let count = 0;
  while (met(day)) {
    count++;
    day = addDays(day, -1);
  }
  return count;
}

/** Lecciones hechas de una lista de ids: es el avance que se ve desde la primera lección. */
export function lessonShare(lessonIds: string[], lessonsDone: Record<string, number>): { done: number; total: number; percent: number } {
  const done = lessonIds.filter((id) => lessonsDone[id]).length;
  return { done, total: lessonIds.length, percent: lessonIds.length === 0 ? 0 : Math.round((done / lessonIds.length) * 100) };
}

/** Cuántas de estas preguntas se han contestado alguna vez: lo que dice «has visto N de M». */
export function coverage(states: Map<string, QuestionState>, questionIds: string[]): { seen: number; total: number } {
  return { seen: questionIds.filter((id) => states.has(id)).length, total: questionIds.length };
}

/** Dominio: porcentaje (0-100) de las preguntas en las cajas 4 o 5, que se alcanzan acertando varios días seguidos. */
export function mastery(states: Map<string, QuestionState>, questionIds: string[]): number {
  if (questionIds.length === 0) return 0;
  const high = questionIds.filter((id) => (states.get(id)?.box ?? 0) >= 4).length;
  return Math.round((high / questionIds.length) * 100);
}
