import { test } from 'node:test';
import assert from 'node:assert/strict';
import { validateUnit, validateIndex, validateAgenda } from './validate-content.mjs';

const q = (n, extra = {}) => ({
  id: `saa-ud01-q${String(n).padStart(3, '0')}`,
  type: 'choice',
  prompt: `Pregunta ${n}`,
  options: ['a', 'b', 'c', 'd'],
  answer: 1,
  explanation: 'Porque sí.',
  source: 'SAA UD1, apartado 1',
  difficulty: 1,
  ...extra,
});

const validUnit = () => ({
  id: 'saa-ud01',
  moduleId: 'saa',
  number: 1,
  title: 'Unidad',
  lessons: [
    { id: 'saa-ud01-l01', kind: 'read', title: 'Lee', section: '1', cards: [{ body: 'Texto' }] },
    { id: 'saa-ud01-l02', kind: 'practice', title: 'Practica', section: '1', questionIds: [1, 2, 3, 4, 5].map((n) => q(n).id) },
  ],
  questions: [1, 2, 3, 4, 5].map((n) => q(n)),
});

const ref = { id: 'saa-ud01', file: 'saa/ud01.json' };
const opts = { exists: () => true };

test('una unidad válida no tiene errores', () => {
  assert.deepEqual(validateUnit(validUnit(), ref, opts).errors, []);
});

test('detecta un id repetido', () => {
  const u = validUnit();
  u.questions[1].id = u.questions[0].id;
  assert.ok(validateUnit(u, ref, opts).errors.some((e) => e.includes(u.questions[0].id)));
});

test('detecta una respuesta fuera de las opciones', () => {
  const u = validUnit();
  u.questions[0].answer = 4;
  assert.ok(validateUnit(u, ref, opts).errors.some((e) => e.includes('answer')));
});

test('detecta una lección que apunta a una pregunta que no existe', () => {
  const u = validUnit();
  u.lessons[1].questionIds[0] = 'saa-ud01-q999';
  assert.ok(validateUnit(u, ref, opts).errors.some((e) => e.includes('saa-ud01-q999')));
});

test('detecta una explicación vacía', () => {
  const u = validUnit();
  u.questions[2].explanation = '  ';
  assert.ok(validateUnit(u, ref, opts).errors.some((e) => e.includes('explanation')));
});

test('detecta pasos repetidos en una pregunta de ordenar', () => {
  const u = validUnit();
  u.questions[0] = { ...u.questions[0], type: 'order', steps: ['a', 'a', 'b'] };
  delete u.questions[0].options;
  assert.ok(validateUnit(u, ref, opts).errors.some((e) => e.includes('repetid')));
});

test('detecta textos repetidos en una pregunta de relacionar', () => {
  const u = validUnit();
  u.questions[0] = { ...u.questions[0], type: 'match', pairs: [['a', 'x'], ['b', 'x'], ['c', 'y']] };
  delete u.questions[0].options;
  assert.ok(validateUnit(u, ref, opts).errors.some((e) => e.includes('repetid')));
});

test('avisa si la opción buena se delata por ser mucho más larga', () => {
  const u = validUnit();
  u.questions[0].options = ['Corta', 'La respuesta buena que es muchísimo más larga que todas las demás', 'Breve', 'Otra'];
  const result = validateUnit(u, ref, opts);
  assert.deepEqual(result.errors, []);
  assert.ok(result.warnings.some((w) => w.includes(u.questions[0].id) && w.includes('larga')));
});

test('avisa si en la unidad la opción buena suele ser la más larga', () => {
  const u = validUnit();
  u.questions = Array.from({ length: 10 }, (_, i) => q(i + 1, { options: ['a', 'bbbb', 'c', 'd'] }));
  u.lessons[1].questionIds = u.questions.map((x) => x.id);
  const result = validateUnit(u, ref, opts);
  assert.deepEqual(result.errors, []);
  assert.ok(result.warnings.some((w) => w.includes('saa-ud01:') && w.includes('100 %')));
});

test('no avisa de la longitud si las buenas están repartidas', () => {
  const u = validUnit();
  u.questions = Array.from({ length: 10 }, (_, i) => q(i + 1, { options: ['a', 'b', 'c', i < 2 ? 'dddd' : 'd'], answer: i < 2 ? 3 : 1 }));
  u.lessons[1].questionIds = u.questions.map((x) => x.id);
  assert.ok(!validateUnit(u, ref, opts).warnings.some((w) => w.includes('más larga en el')));
});

test('detecta un mapa conceptual que no existe', () => {
  const u = { ...validUnit(), conceptMap: { src: 'img/no.png', credit: 'Junta' } };
  const errors = validateUnit(u, ref, { exists: () => false }).errors;
  assert.ok(errors.some((e) => e.includes('img/no.png')));
});

test('avisa (sin error) si una pregunta no está en ninguna práctica', () => {
  const u = validUnit();
  u.questions.push(q(6));
  const result = validateUnit(u, ref, opts);
  assert.deepEqual(result.errors, []);
  assert.ok(result.warnings.some((w) => w.includes('saa-ud01-q006')));
});

test('el índice solo admite febrero o junio como examen de una unidad', () => {
  const index = (exam) => ({ modules: [{ id: 'saa', code: 'SAA', name: 'x', color: '#000', units: [{ id: 'saa-ud01', number: 1, title: 'U', exam }] }] });
  assert.deepEqual(validateIndex(index('feb')), []);
  assert.deepEqual(validateIndex(index(undefined)), []);
  assert.deepEqual(validateIndex(index('marzo')), ["saa-ud01: 'exam' debe ser 'feb' o 'jun'"]);
});

test('el índice exige módulos con unidades numeradas', () => {
  assert.deepEqual(validateIndex({ modules: [{ id: 'saa', code: 'SAA', name: 'x', color: '#000', units: [ref] }] }), [
    "saa-ud01: falta 'number' o 'title'",
  ]);
});

test('agenda: enlaces del plan y fechas', () => {
  const index = { modules: [{ id: 'pia', units: [{ id: 'pia-ud03', file: 'pia/ud03.json' }, { id: 'pia-ud09' }] }] };
  const ok = {
    deadlines: [{ id: 't3', module: 'pia', due: '2026-12-16T23:55' }],
    plan: { days: [{ date: '2026-12-14', items: [{ t: 'a', min: 5, go: '/unidad/pia-ud03' }, { t: 'b', min: 5, go: '/quiz/misses/pia' }] }] },
  };
  assert.deepEqual(validateAgenda(ok, index), []);
  const bad = {
    deadlines: [{ id: 't3', module: 'xyz', due: '16/12' }],
    plan: { days: [{ date: '2026-12-14', items: [{ t: 'a', min: 5, go: '/unidad/pia-ud09' }, { t: '', min: 5 }] }, { date: '2026-12-13', items: [] }] },
  };
  assert.equal(validateAgenda(bad, index).length, 5);
});

const explainUnit = (explain) => {
  const u = validUnit();
  u.lessons[0].cards = [{ body: 'Usa `append(x)` y **cola**.' }];
  u.explain = explain;
  return u;
};
const ex = (extra = {}) => ({ term: 'append(x)', what: 'Añade x al final.', steps: [{ say: 'Antes', boxes: ['a'] }], ...extra });

test('una explicación bien hecha no da errores', () => {
  assert.deepEqual(validateUnit(explainUnit([ex(), ex({ term: 'cola' })]), ref, opts).errors, []);
});

test('detecta un término de explicación que no sale en la unidad', () => {
  const errors = validateUnit(explainUnit([ex({ term: 'pop()' })]), ref, opts).errors;
  assert.ok(errors.some((e) => e.includes('pop()')));
});

test('detecta una explicación sin ejemplo ni pasos', () => {
  assert.equal(validateUnit(explainUnit([ex({ steps: undefined })]), ref, opts).errors.length, 1);
});

test('detecta un mark fuera de las cajitas', () => {
  const errors = validateUnit(explainUnit([ex({ steps: [{ say: 'x', boxes: ['a', 'b'], mark: [2] }] })]), ref, opts).errors;
  assert.equal(errors.length, 1);
});

test('detecta un término de explicación repetido', () => {
  assert.equal(validateUnit(explainUnit([ex(), ex()]), ref, opts).errors.length, 1);
});

test('un término en negrita con código dentro se escribe sin comillas invertidas', () => {
  const u = explainUnit([ex({ term: 'pop(i)' })]);
  u.lessons[0].cards = [{ body: 'Usa **`pop(i)`**.' }];
  assert.deepEqual(validateUnit(u, ref, opts).errors, []);
});

const studyUnit = (card) => {
  const u = validUnit();
  u.lessons[0].cards = [card];
  return u;
};

test('una tarjeta con código, salida, Pruébalo y pregunta intercalada es válida', () => {
  const card = { body: 'Texto', code: 'print(1)', output: '1', run: true, check: q(1).id };
  assert.deepEqual(validateUnit(studyUnit(card), ref, opts).errors, []);
});

test('detecta una pregunta intercalada que no existe', () => {
  const errors = validateUnit(studyUnit({ body: 'Texto', check: 'saa-ud01-q999' }), ref, opts).errors;
  assert.ok(errors.some((e) => e.includes('saa-ud01-q999')));
});

test('detecta run u output sin código', () => {
  assert.equal(validateUnit(studyUnit({ body: 'Texto', run: true, output: '1' }), ref, opts).errors.length, 2);
});

test('una lección de leer admite hasta 16 tarjetas', () => {
  const u = validUnit();
  u.lessons[0].cards = Array.from({ length: 16 }, (_, i) => ({ body: `t${i}` }));
  assert.deepEqual(validateUnit(u, ref, opts).errors, []);
  u.lessons[0].cards.push({ body: 'una más' });
  assert.equal(validateUnit(u, ref, opts).errors.length, 1);
});
