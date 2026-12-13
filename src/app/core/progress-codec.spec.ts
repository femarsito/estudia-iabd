import { AnswerRecord, Progress } from './models';
import { emptyProgress, mergeProgress, parseProgress, serializeProgress } from './progress-codec';

const ans = (q: string, at: number): AnswerRecord => ({ q, ok: true, at, ms: 1000 });
const withAnswers = (answers: AnswerRecord[], lessonsDone: Record<string, number> = {}): Progress => ({
  ...emptyProgress(),
  answers,
  lessonsDone,
});

describe('parseProgress', () => {
  it('devuelve null si no es JSON', () => {
    expect(parseProgress('{')).toBeNull();
  });

  it('devuelve null con una versión desconocida', () => {
    expect(parseProgress('{"version":2}')).toBeNull();
  });

  it('devuelve null si una respuesta tiene tipos incorrectos', () => {
    const bad = { ...emptyProgress(), answers: [{ q: 1, ok: 'sí', at: 'ayer', ms: 0 }] };
    expect(parseProgress(JSON.stringify(bad))).toBeNull();
  });

  describe('con un archivo manipulado', () => {
    const base = () => ({ ...emptyProgress(), answers: [ans('a', 1000)] });
    const parse = (o: unknown) => parseProgress(JSON.stringify(o));

    it('rechaza instantes absurdos, negativos o infinitos', () => {
      expect(parse({ ...base(), answers: [{ q: 'a', ok: true, at: 1e20, ms: 1 }] })).toBeNull();
      expect(parse({ ...base(), answers: [{ q: 'a', ok: true, at: -5, ms: 1 }] })).toBeNull();
      expect(parseProgress('{"version":1,"answers":[{"q":"a","ok":true,"at":1e999,"ms":1}],"lessonsDone":{},"flags":{},"settings":{"goalMinutes":10,"theme":"system"}}')).toBeNull();
    });

    it('rechaza tiempos de respuesta negativos o de más de un día', () => {
      expect(parse({ ...base(), answers: [{ q: 'a', ok: true, at: 1, ms: -1 }] })).toBeNull();
      expect(parse({ ...base(), answers: [{ q: 'a', ok: true, at: 1, ms: 90_000_000 }] })).toBeNull();
    });

    it('rechaza fechas absurdas en lecciones y marcas, y notas que no son texto', () => {
      expect(parse({ ...base(), lessonsDone: { l: 1e20 } })).toBeNull();
      expect(parse({ ...base(), flags: { q: { at: 1e20 } } })).toBeNull();
      expect(parse({ ...base(), flags: { q: { at: 1, note: 42 } } })).toBeNull();
    });

    it('rechaza un archivo enorme sin llegar a leerlo', () => {
      expect(parse({ ...base(), relleno: 'x'.repeat(5_000_001) })).toBeNull();
      expect(parse(base())).not.toBeNull();
    });

    it('rechaza demasiadas respuestas', () => {
      const many = Array.from({ length: 200_001 }, (_, i) => ({ q: 'a', ok: true, at: i, ms: 1 }));
      expect(parse({ ...base(), answers: many })).toBeNull();
    });

    it('descarta los campos que no son del progreso', () => {
      const dirty = { ...base(), extra: 'x', answers: [{ q: 'a', ok: true, at: 1, ms: 1, oculto: 'y' }], settings: { goalMinutes: 10, theme: 'system', otro: 1 } };
      const clean = parse(dirty)!;
      expect(clean).not.toHaveProperty('extra');
      expect(clean.answers[0]).toEqual({ q: 'a', ok: true, at: 1, ms: 1 });
      expect(clean.settings).toEqual({ goalMinutes: 10, theme: 'system' });
    });

    it('una clave llamada __proto__ no toca el prototipo', () => {
      const p = parseProgress('{"version":1,"answers":[],"lessonsDone":{"__proto__":5},"flags":{},"settings":{"goalMinutes":10,"theme":"system"}}')!;
      expect(({} as Record<string, unknown>)['5']).toBeUndefined();
      expect(Object.getPrototypeOf(p.lessonsDone)).toBe(Object.prototype);
    });
  });

  it('serializar y volver a parsear deja el progreso igual', () => {
    const p = withAnswers([ans('a', 1)], { l1: 5 });
    expect(parseProgress(serializeProgress(p))).toEqual(p);
  });
});

describe('mergeProgress', () => {
  it('fusionar un progreso consigo mismo no duplica respuestas', () => {
    const p = withAnswers([ans('a', 1), ans('b', 2)]);
    expect(mergeProgress(p, p).answers.length).toBe(2);
  });

  it('une las respuestas de dos dispositivos', () => {
    const a = withAnswers([ans('a', 1), ans('b', 2)]);
    const b = withAnswers([ans('b', 2), ans('c', 3)]);
    expect(mergeProgress(a, b).answers.length).toBe(3);
  });

  it('en las lecciones hechas se queda la fecha más antigua', () => {
    const a = withAnswers([], { l1: 10 });
    const b = withAnswers([], { l1: 5, l2: 7 });
    expect(mergeProgress(a, b).lessonsDone).toEqual({ l1: 5, l2: 7 });
  });

  it('en las marcas gana la más reciente y los ajustes son los del primero', () => {
    const a: Progress = { ...emptyProgress(), flags: { q1: { at: 1 } }, settings: { goalMinutes: 15, theme: 'dark' } };
    const b: Progress = { ...emptyProgress(), flags: { q1: { at: 9, note: 'mal' } } };
    const merged = mergeProgress(a, b);
    expect(merged.flags['q1']).toEqual({ at: 9, note: 'mal' });
    expect(merged.settings.goalMinutes).toBe(15);
  });

  it('los ajustes son los del que los cambió más tarde', () => {
    const a: Progress = { ...emptyProgress(), settings: { goalMinutes: 15, theme: 'light' }, settingsAt: 1 };
    const b: Progress = { ...emptyProgress(), settings: { goalMinutes: 5, theme: 'dark' }, settingsAt: 2 };
    const merged = mergeProgress(a, b);
    expect(merged.settings).toEqual({ goalMinutes: 5, theme: 'dark' });
    expect(merged.settingsAt).toBe(2);
    expect(mergeProgress(b, a).settings.theme).toBe('dark');
  });

  it('un progreso con ajustes cambiados gana a uno que nunca los cambió', () => {
    const a: Progress = { ...emptyProgress(), settings: { goalMinutes: 15, theme: 'dark' } };
    const b: Progress = { ...emptyProgress(), settings: { goalMinutes: 5, theme: 'light' }, settingsAt: 3 };
    expect(mergeProgress(a, b).settings.theme).toBe('light');
  });
});

describe('settingsAt', () => {
  it('se acepta si es un número y se rechaza si no lo es', () => {
    const ok = { ...emptyProgress(), settingsAt: 7 };
    expect(parseProgress(JSON.stringify(ok))?.settingsAt).toBe(7);
    expect(parseProgress(JSON.stringify({ ...emptyProgress(), settingsAt: 'ayer' }))).toBeNull();
  });
});

describe('plan', () => {
  it('al unir dos dispositivos gana la marca más reciente, también si es desmarcar', () => {
    const a = { ...emptyProgress(), plan: { 'plan:2026-12-14:0': { done: true, at: 100 }, 'plan:2026-12-14:1': { done: true, at: 100 } } };
    const b = { ...emptyProgress(), plan: { 'plan:2026-12-14:0': { done: false, at: 200 }, 'plan:2026-12-14:1': { done: false, at: 50 } } };
    expect(mergeProgress(a, b).plan).toEqual({ 'plan:2026-12-14:0': { done: false, at: 200 }, 'plan:2026-12-14:1': { done: true, at: 100 } });
    expect(mergeProgress(b, a).plan).toEqual(mergeProgress(a, b).plan);
  });

  it('se guarda y se lee, y se rechaza si está mal formado', () => {
    const p = { ...emptyProgress(), plan: { k: { done: true, at: 1 } } };
    expect(parseProgress(serializeProgress(p))?.plan).toEqual({ k: { done: true, at: 1 } });
    expect(parseProgress(JSON.stringify({ ...p, plan: { k: { done: 'sí', at: 1 } } }))).toBeNull();
    expect(parseProgress(serializeProgress(emptyProgress()))?.plan).toBeUndefined();
  });
});
