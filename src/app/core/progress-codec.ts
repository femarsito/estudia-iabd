import { AnswerRecord, Progress } from './models';

export function emptyProgress(): Progress {
  return { version: 1, answers: [], lessonsDone: {}, flags: {}, settings: { goalMinutes: 10, theme: 'system' } };
}

/** Un archivo importado puede venir de cualquier sitio: se acota lo que se acepta. */
const MAX_TEXT = 5_000_000;
const MAX_ANSWERS = 200_000;
const MAX_TIMESTAMP = 4_102_444_800_000; // año 2100
const MAX_ANSWER_MS = 86_400_000; // un día

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

const isTimestamp = (n: unknown): n is number => typeof n === 'number' && Number.isFinite(n) && n >= 0 && n <= MAX_TIMESTAMP;

const isAnswer = (a: unknown): a is AnswerRecord =>
  isRecord(a) &&
  typeof a['q'] === 'string' &&
  typeof a['ok'] === 'boolean' &&
  isTimestamp(a['at']) &&
  typeof a['ms'] === 'number' &&
  Number.isFinite(a['ms']) &&
  a['ms'] >= 0 &&
  a['ms'] <= MAX_ANSWER_MS;

const isTimestampMap = (v: unknown) => isRecord(v) && Object.values(v).every(isTimestamp);

const isFlagMap = (v: unknown) =>
  isRecord(v) && Object.values(v).every((f) => isRecord(f) && isTimestamp(f['at']) && (f['note'] === undefined || typeof f['note'] === 'string'));

const isPlanMap = (v: unknown) => isRecord(v) && Object.values(v).every((m) => isRecord(m) && typeof m['done'] === 'boolean' && isTimestamp(m['at']));

const isSettings = (s: unknown) =>
  isRecord(s) && [5, 10, 15].includes(s['goalMinutes'] as number) && ['system', 'light', 'dark'].includes(s['theme'] as string);

/** Lee un progreso guardado o importado; null si no es válido. */
export function parseProgress(text: string): Progress | null {
  if (text.length > MAX_TEXT) return null;
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    return null;
  }
  const valid =
    isRecord(data) &&
    data['version'] === 1 &&
    Array.isArray(data['answers']) &&
    data['answers'].length <= MAX_ANSWERS &&
    data['answers'].every(isAnswer) &&
    isTimestampMap(data['lessonsDone']) &&
    isFlagMap(data['flags']) &&
    isSettings(data['settings']) &&
    (data['settingsAt'] === undefined || isTimestamp(data['settingsAt'])) &&
    (data['plan'] === undefined || isPlanMap(data['plan']));
  if (!valid) return null;
  return clean(data as unknown as Progress);
}

/** Reconstruye el progreso solo con los campos conocidos: lo demás que traiga el archivo no se guarda. */
function clean(p: Progress): Progress {
  const progress: Progress = {
    version: 1,
    answers: p.answers.map((a) => ({ q: a.q, ok: a.ok, at: a.at, ms: a.ms })),
    lessonsDone: Object.fromEntries(Object.entries(p.lessonsDone)),
    flags: Object.fromEntries(Object.entries(p.flags).map(([id, f]) => [id, f.note === undefined ? { at: f.at } : { at: f.at, note: f.note }])),
    settings: { goalMinutes: p.settings.goalMinutes, theme: p.settings.theme },
  };
  if (p.plan) progress.plan = Object.fromEntries(Object.entries(p.plan).map(([k, m]) => [k, { done: m.done, at: m.at }]));
  return p.settingsAt === undefined ? progress : { ...progress, settingsAt: p.settingsAt };
}

export function serializeProgress(p: Progress): string {
  return JSON.stringify(p);
}

/** Une dos progresos sin perder nada; los ajustes son los del que los cambió más tarde (los de `a` si hay empate). */
export function mergeProgress(a: Progress, b: Progress): Progress {
  const answers = new Map<string, AnswerRecord>();
  for (const r of [...a.answers, ...b.answers]) answers.set(`${r.q}|${r.at}`, r);

  const lessonsDone = { ...a.lessonsDone };
  for (const [id, at] of Object.entries(b.lessonsDone)) lessonsDone[id] = Math.min(at, lessonsDone[id] ?? at);

  const flags = { ...a.flags };
  for (const [id, f] of Object.entries(b.flags)) if (!flags[id] || f.at > flags[id].at) flags[id] = f;

  const plan = { ...a.plan };
  for (const [k, m] of Object.entries(b.plan ?? {})) if (!plan[k] || m.at > plan[k].at) plan[k] = m;

  const newer = (b.settingsAt ?? 0) > (a.settingsAt ?? 0) ? b : a;
  const merged: Progress = {
    version: 1,
    answers: [...answers.values()].sort((x, y) => x.at - y.at),
    lessonsDone,
    flags,
    settings: newer.settings,
  };
  if (Object.keys(plan).length) merged.plan = plan;
  const settingsAt = Math.max(a.settingsAt ?? 0, b.settingsAt ?? 0);
  return settingsAt > 0 ? { ...merged, settingsAt } : merged;
}
