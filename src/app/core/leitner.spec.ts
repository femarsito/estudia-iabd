import { AnswerRecord, QuestionState } from './models';
import { addDays, localDay } from './dates';
import { computeStates, missedIds, reviewQueue } from './leitner';

const day = (d: number, h = 10) => new Date(2026, 10, d, h).getTime();
const ans = (q: string, ok: boolean, at: number): AnswerRecord => ({ q, ok, at, ms: 5000 });

describe('computeStates', () => {
  it('un fallo devuelve la pregunta a la caja 1 con repaso al día siguiente', () => {
    const states = computeStates(
      [ans('a', true, day(1)), ans('a', true, day(2)), ans('a', false, day(3))],
      new Set(['a']),
    );
    expect(states.get('a')).toEqual({ box: 1, due: addDays(localDay(day(3)), 1), lastAt: day(3), lastOk: false });
  });

  it('cinco aciertos en los días que tocan dejan la pregunta en la caja 5 y no pasa de ahí', () => {
    // Cada acierto llega el día del repaso: 1, 2, 4, 8, 16 y un último pasado el límite.
    const answers = [1, 2, 4, 8, 16, 32].map((d) => ans('a', true, day(d)));
    const st = computeStates(answers, new Set(['a'])).get('a')!;
    expect(st.box).toBe(5);
    expect(st.due).toBe(addDays(localDay(day(32)), 16));
  });

  it('varios aciertos el mismo día no suben la caja', () => {
    const answers = [10, 11, 12].map((h) => ans('a', true, day(1, h)));
    const st = computeStates(answers, new Set(['a'])).get('a')!;
    expect(st.box).toBe(1);
    expect(st.due).toBe(addDays(localDay(day(1)), 1));
  });

  it('acertar antes de que toque repasar no adelanta ni la caja ni el repaso', () => {
    const answers = [ans('a', true, day(1)), ans('a', true, day(2)), ans('a', true, day(3))];
    const st = computeStates(answers, new Set(['a'])).get('a')!;
    expect(st.box).toBe(2);
    expect(st.due).toBe(addDays(localDay(day(2)), 2));
  });

  it('acertar el día que toca o más tarde sí sube la caja', () => {
    const answers = [ans('a', true, day(1)), ans('a', true, day(2)), ans('a', true, day(4))];
    const st = computeStates(answers, new Set(['a'])).get('a')!;
    expect(st.box).toBe(3);
    expect(st.due).toBe(addDays(localDay(day(4)), 4));
  });

  it('un fallo vuelve a la caja 1 aunque no tocara repasar', () => {
    const answers = [ans('a', true, day(1)), ans('a', true, day(2)), ans('a', false, day(3))];
    expect(computeStates(answers, new Set(['a'])).get('a')!.box).toBe(1);
  });

  it('ignora preguntas que ya no existen en el contenido', () => {
    const states = computeStates([ans('borrada', true, day(1))], new Set(['a']));
    expect(states.has('borrada')).toBe(false);
  });

  it('da lo mismo con las respuestas desordenadas', () => {
    const ordered = [ans('a', true, day(1)), ans('a', false, day(2)), ans('a', true, day(3))];
    const shuffled = [ordered[2], ordered[0], ordered[1]];
    expect(computeStates(shuffled, new Set(['a']))).toEqual(computeStates(ordered, new Set(['a'])));
  });
});

describe('missedIds', () => {
  const st = (lastOk: boolean): QuestionState => ({ box: 1, due: '2027-01-01', lastAt: 0, lastOk });

  it('son las preguntas cuya última respuesta fue un fallo, vengan o no a repaso', () => {
    const states = new Map([['a', st(false)], ['b', st(true)], ['c', st(false)]]);
    expect(missedIds(states).sort()).toEqual(['a', 'c']);
  });

  it('una pregunta fallada y acertada después ya no cuenta', () => {
    const states = computeStates([ans('a', false, day(1)), ans('a', true, day(2))], new Set(['a']));
    expect(missedIds(states)).toEqual([]);
  });
});

describe('reviewQueue', () => {
  const st = (box: QuestionState['box'], due: string, lastOk: boolean): QuestionState => ({ box, due, lastAt: 0, lastOk });

  it('devuelve como mucho 15 y primero las falladas', () => {
    const states = new Map<string, QuestionState>();
    for (let i = 0; i < 18; i++) states.set(`ok${i}`, st(3, '2026-11-10', true));
    states.set('ko1', st(1, '2026-11-17', false));
    states.set('ko2', st(1, '2026-11-18', false));
    const queue = reviewQueue(states, '2026-11-18');
    expect(queue.length).toBe(15);
    expect(queue.slice(0, 2).sort()).toEqual(['ko1', 'ko2']);
  });

  it('no incluye las que vencen mañana', () => {
    const states = new Map([['a', st(2, '2026-11-19', true)]]);
    expect(reviewQueue(states, '2026-11-18')).toEqual([]);
  });
});
