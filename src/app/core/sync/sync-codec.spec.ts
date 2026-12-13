import { AnswerRecord, Progress } from '../models';
import { emptyProgress } from '../progress-codec';
import { fromRemote, marksOf, pending, toRemote } from './sync-codec';

const at = (d: number, h = 10, min = 0) => new Date(2026, 11, d, h, min).getTime();
const ans = (q: string, when: number): AnswerRecord => ({ q, ok: true, at: when, ms: 1500 });
const progress = (over: Partial<Progress> = {}): Progress => ({ ...emptyProgress(), ...over });

describe('toRemote y fromRemote', () => {
  it('ir y volver deja el progreso igual', () => {
    const p = progress({
      answers: [ans('a', at(1)), ans('b', at(2))],
      lessonsDone: { 'saa-ud01-l01': at(1) },
      flags: { a: { at: at(2), note: 'dudosa' } },
      settings: { goalMinutes: 15, theme: 'dark' },
      settingsAt: at(3),
    });
    expect(fromRemote(toRemote(p))).toEqual(p);
  });

  it('guarda cada respuesta en el documento de su día, con la clave pregunta|instante', () => {
    const snap = toRemote(progress({ answers: [ans('a', at(1)), ans('b', at(2))] }));
    expect(Object.keys(snap.answersByDay).sort()).toEqual(['2026-12-01', '2026-12-02']);
    expect(Object.keys(snap.answersByDay['2026-12-01'])).toEqual([`a|${at(1)}`]);
  });

  it('una respuesta a las 23:59 y otra a las 00:01 van a días distintos', () => {
    const snap = toRemote(progress({ answers: [ans('a', at(1, 23, 59)), ans('b', at(2, 0, 1))] }));
    expect(Object.keys(snap.answersByDay)).toEqual(['2026-12-01', '2026-12-02']);
  });

  it('no manda campos sin valor, que Firestore rechaza', () => {
    const snap = toRemote(progress({ flags: { a: { at: 5, note: undefined } } }));
    expect('note' in snap.state!.flags['a']).toBe(false);
  });

  it('sin estado remoto sale un progreso vacío válido', () => {
    expect(fromRemote({ answersByDay: {}, state: null })).toEqual(emptyProgress());
  });

  it('si el estado no llegó a subirse, las respuestas de los días no se pierden', () => {
    const snap = toRemote(progress({ answers: [ans('a', at(1))] }));
    const p = fromRemote({ answersByDay: snap.answersByDay, state: null });
    expect(p.answers.map((a) => a.q)).toEqual(['a']);
    expect(p.settings).toEqual(emptyProgress().settings);
  });

  it('los ajustes nunca cambiados siguen sin marca de tiempo al volver', () => {
    expect(fromRemote(toRemote(progress())).settingsAt).toBeUndefined();
  });
});

describe('pending', () => {
  it('con lo mismo que ya está subido no queda nada pendiente', () => {
    const snap = toRemote(progress({ answers: [ans('a', at(1))] }));
    expect(pending(snap, marksOf(snap))).toEqual({ days: [], state: false });
  });

  it('una respuesta nueva deja pendiente solo su día', () => {
    const before = toRemote(progress({ answers: [ans('a', at(1)), ans('b', at(2))] }));
    const after = toRemote(progress({ answers: [ans('a', at(1)), ans('b', at(2)), ans('c', at(2, 11))] }));
    expect(pending(after, marksOf(before))).toEqual({ days: ['2026-12-02'], state: false });
  });

  it('un día nuevo cuenta como pendiente', () => {
    const before = toRemote(progress());
    const after = toRemote(progress({ answers: [ans('a', at(5))] }));
    expect(pending(after, marksOf(before)).days).toEqual(['2026-12-05']);
  });

  it('cambiar un ajuste o terminar una lección deja pendiente el estado', () => {
    const before = toRemote(progress());
    expect(pending(toRemote(progress({ settings: { goalMinutes: 5, theme: 'system' }, settingsAt: 9 })), marksOf(before)).state).toBe(true);
    expect(pending(toRemote(progress({ lessonsDone: { l: 1 } })), marksOf(before)).state).toBe(true);
  });

  it('el orden de las claves del estado remoto no cuenta como cambio', () => {
    const local = toRemote(progress({ lessonsDone: { a: 1, b: 2 } }));
    const remote = { ...local, state: { ...local.state!, lessonsDone: { b: 2, a: 1 } } };
    expect(pending(local, marksOf(remote)).state).toBe(false);
  });

  it('con un remoto sin estado, el estado local queda pendiente', () => {
    const local = toRemote(progress());
    expect(pending(local, marksOf({ answersByDay: {}, state: null })).state).toBe(true);
  });
});

describe('plan en la nube', () => {
  it('sube y baja las casillas del plan', () => {
    const p: Progress = { ...emptyProgress(), plan: { k: { done: false, at: 5 } } };
    expect(fromRemote(toRemote(p)).plan).toEqual({ k: { done: false, at: 5 } });
    expect(toRemote(emptyProgress()).state).not.toHaveProperty('plan');
  });
});
