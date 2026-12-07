import { ChoiceQ, Question, QuestionState, Unit } from './models';
import { missedIds, reviewQueue } from './leitner';

export type QuizMode = 'practice' | 'exam' | 'sim' | 'review' | 'misses';

export interface QuizContext {
  units: Unit[];
  lessonId?: string;
  states: Map<string, QuestionState>;
  today: string;
  rng: () => number;
}

export const EXAM_SIZE = 10;
export const SIM_SIZE = 25;
export const MISSES_MAX = 30;

/** Cuánto más probable es que salga una pregunta: las falladas y las que nunca has visto, antes que las que ya sabes. */
const WEIGHT = { failed: 4, unseen: 3, known: 1 };

/** «Todas…» o «Ninguna…» se refieren a las demás opciones: si se barajan pierden sentido. */
const FIXED_OPTION = /^(todas|ninguna)\b/i;

/** Baraja de verdad (Fisher-Yates); `sort(() => Math.random() - 0.5)` no reparte por igual. */
export function shuffle<T>(items: T[], rng: () => number = Math.random): T[] {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

/** Baraja hasta que el orden cambie, para que una pregunta de ordenar no empiece ya resuelta. Nunca se cuelga. */
export function shuffleDifferent<T>(items: T[], rng: () => number = Math.random): T[] {
  if (new Set(items).size < 2) return [...items]; // no hay otro orden posible
  for (let attempt = 0; attempt < 50; attempt++) {
    const out = shuffle(items, rng);
    if (out.some((x, i) => x !== items[i])) return out;
  }
  return [...items.slice(1), items[0]]; // con ≥2 valores distintos, girar uno siempre cambia el orden
}

export function shuffleOptions(q: ChoiceQ, rng: () => number): ChoiceQ {
  if (q.options.some((o) => FIXED_OPTION.test(o))) return q;
  const order = shuffle(q.options.map((_, i) => i), rng);
  return { ...q, options: order.map((i) => q.options[i]), answer: order.indexOf(q.answer) };
}

/** Elige `size` preguntas distintas con más peso para las falladas y las no vistas (muestreo ponderado sin repetición). */
function pickWeighted(questions: Question[], states: Map<string, QuestionState>, size: number, rng: () => number): Question[] {
  const weight = (q: Question) => {
    const s = states.get(q.id);
    return !s ? WEIGHT.unseen : s.lastOk ? WEIGHT.known : WEIGHT.failed;
  };
  return questions
    .map((q) => ({ q, key: Math.pow(Math.max(rng(), 1e-12), 1 / weight(q)) }))
    .sort((a, b) => b.key - a.key)
    .slice(0, size)
    .map((x) => x.q);
}

function pickQuestions(mode: QuizMode, ctx: QuizContext): Question[] {
  const all = ctx.units.flatMap((u) => u.questions);
  const byId = new Map(all.map((q) => [q.id, q]));
  const fromIds = (ids: string[]) => ids.map((id) => byId.get(id)).filter((q): q is Question => !!q);
  switch (mode) {
    case 'practice': {
      const lesson = ctx.units.flatMap((u) => u.lessons).find((l) => l.id === ctx.lessonId);
      return fromIds(lesson?.questionIds ?? []);
    }
    case 'exam':
      return pickWeighted(all, ctx.states, EXAM_SIZE, ctx.rng);
    case 'sim':
      return pickWeighted(all, ctx.states, SIM_SIZE, ctx.rng);
    case 'review':
      return fromIds(reviewQueue(ctx.states, ctx.today));
    case 'misses':
      return shuffle(fromIds(missedIds(ctx.states)), ctx.rng).slice(0, MISSES_MAX);
    default:
      return []; // un modo que no existe (por ejemplo, escrito a mano en la dirección) no rompe la pantalla
  }
}

export function buildQuiz(mode: QuizMode, ctx: QuizContext): Question[] {
  return pickQuestions(mode, ctx).map((q) => (q.type === 'choice' ? shuffleOptions(q, ctx.rng) : q));
}
