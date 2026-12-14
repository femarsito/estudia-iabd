// Valida public/content: índice y unidades. Uso: node scripts/validate-content.mjs public/content
import { existsSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const MODULES = ['bda', 'mia', 'pia', 'saa', 'sbd'];
const KINDS = ['read', 'practice', 'pc'];
const blank = (s) => typeof s !== 'string' || s.trim() === '';

export function validateIndex(index) {
  const errors = [];
  if (!Array.isArray(index?.modules)) return ["index: falta 'modules'"];
  for (const m of index.modules) {
    if (!MODULES.includes(m.id)) errors.push(`index: módulo desconocido '${m.id}'`);
    if (blank(m.name) || blank(m.code) || blank(m.color)) errors.push(`${m.id}: falta 'name', 'code' o 'color'`);
    for (const u of m.units ?? []) {
      if (typeof u.number !== 'number' || blank(u.title)) errors.push(`${u.id}: falta 'number' o 'title'`);
      if (u.exam !== undefined && !['feb', 'jun'].includes(u.exam)) errors.push(`${u.id}: 'exam' debe ser 'feb' o 'jun'`);
    }
  }
  return errors;
}

function questionErrors(q) {
  const e = [];
  const at = (msg) => e.push(`${q.id}: ${msg}`);
  if (blank(q.prompt)) at("'prompt' vacío");
  if (blank(q.explanation)) at("'explanation' vacía");
  if (blank(q.source)) at("'source' vacío");
  if (![1, 2, 3].includes(q.difficulty)) at("'difficulty' debe ser 1, 2 o 3");
  switch (q.type) {
    case 'choice': {
      const n = q.options?.length ?? 0;
      if (n < 2 || n > 4) at('entre 2 y 4 opciones');
      if (new Set(q.options).size !== n) at('opciones repetidas');
      if (!Number.isInteger(q.answer) || q.answer < 0 || q.answer >= n) at("'answer' fuera de las opciones");
      break;
    }
    case 'truefalse':
      if (typeof q.answer !== 'boolean') at("'answer' debe ser true o false");
      break;
    case 'match':
      if (!(q.pairs?.length >= 3 && q.pairs.length <= 5)) at('de 3 a 5 parejas');
      for (const side of [0, 1]) if (duplicateIds((q.pairs ?? []).map((p) => p[side])).length) at('textos repetidos en las parejas');
      break;
    case 'order':
      if (!(q.steps?.length >= 3 && q.steps.length <= 6)) at('de 3 a 6 pasos');
      if (duplicateIds(q.steps ?? []).length) at('pasos repetidos');
      break;
    case 'fill':
      if ((q.code ?? '').split('___').length !== 2) at("'code' debe tener exactamente un hueco ___");
      if (!Array.isArray(q.answer) || q.answer.length === 0 || q.answer.some(blank)) at("'answer' debe ser una lista de respuestas aceptadas");
      break;
    default:
      at(`tipo desconocido '${q.type}'`);
  }
  return e;
}

function lessonErrors(l, questionIds) {
  const e = [];
  const at = (msg) => e.push(`${l.id}: ${msg}`);
  if (!KINDS.includes(l.kind)) at(`tipo de lección desconocido '${l.kind}'`);
  if (blank(l.title)) at("'title' vacío");
  const cards = l.cards?.length ?? 0;
  const qs = l.questionIds?.length ?? 0;
  if (l.kind === 'read' && (cards < 1 || cards > 16)) at('una lección de leer lleva de 1 a 16 tarjetas');
  for (const [i, c] of (l.cards ?? []).entries()) {
    if (c.check !== undefined && !questionIds.has(c.check)) at(`tarjeta ${i + 1}: la pregunta ${c.check} no existe`);
    if (blank(c.code) && c.run) at(`tarjeta ${i + 1}: 'run' sin 'code'`);
    if (blank(c.code) && c.output !== undefined) at(`tarjeta ${i + 1}: 'output' sin 'code'`);
  }
  if (l.kind === 'practice' && (qs < 5 || qs > 12)) at('una práctica lleva de 5 a 12 preguntas');
  if (l.kind === 'pc' && !(l.steps?.length >= 1)) at('una práctica de PC lleva al menos un paso');
  for (const id of l.questionIds ?? []) if (!questionIds.has(id)) at(`la pregunta ${id} no existe`);
  return e;
}

function duplicateIds(ids) {
  const seen = new Set();
  return ids.filter((id) => seen.has(id) || !seen.add(id));
}

/** La buena se adivina si es la más larga con diferencia (más de 12 caracteres y un 35 % sobre la media de las otras). */
function answerStandsOut(q) {
  if (q.type !== 'choice' || !Array.isArray(q.options)) return false;
  const lengths = q.options.map((o) => o.length);
  const others = lengths.filter((_, i) => i !== q.answer);
  const longest = Math.max(...others);
  const mean = others.reduce((a, b) => a + b, 0) / others.length;
  const right = lengths[q.answer];
  return right > longest && right - longest >= 12 && right >= 1.35 * mean;
}

/** Por azar la buena sería la más larga en un 25 % de las de 4 opciones; por encima de esto se nota. */
const LONGEST_LIMIT = 0.3;

/** Parte de las preguntas de test (con 10 o más) en que la buena es la única opción más larga; null si hay pocas. */
function longestShare(questions) {
  const choice = questions.filter((q) => q.type === 'choice' && Array.isArray(q.options));
  if (choice.length < 10) return null;
  const longest = choice.filter((q) => {
    const lengths = q.options.map((o) => o.length);
    const max = Math.max(...lengths);
    return lengths[q.answer] === max && lengths.filter((n) => n === max).length === 1;
  });
  return longest.length / choice.length;
}

/** Glosario de explicaciones: cada término sale como `código` o **negrita** en las tarjetas o pasos de la unidad. */
function explainErrors(unit) {
  const e = [];
  const texts = unit.lessons.flatMap((l) => [...(l.cards ?? []).map((c) => c.body), ...(l.steps ?? []).map((s) => s.text)]);
  const marked = new Set(texts.flatMap((t) => [...(t ?? '').matchAll(/`([^`]+)`|\*\*(.+?)\*\*/g)].map((m) => m[1] ?? m[2].replace(/`/g, ''))));
  for (const t of duplicateIds((unit.explain ?? []).map((x) => x.term))) e.push(`${unit.id}: explicación repetida '${t}'`);
  for (const x of unit.explain ?? []) {
    const at = (msg) => e.push(`${unit.id}, explicación '${x.term}': ${msg}`);
    if (!marked.has(x.term)) at('el término no sale como código ni negrita en la unidad');
    if (blank(x.what)) at("'what' vacío");
    if (blank(x.example) && !(x.steps?.length > 0)) at("lleva 'example' o 'steps'");
    for (const s of x.steps ?? []) {
      if (blank(s.say)) at("un paso sin 'say'");
      if ((s.mark ?? []).some((i) => !Number.isInteger(i) || i < 0 || i >= (s.boxes?.length ?? 0))) at('un mark fuera de las cajitas');
    }
  }
  return e;
}

/** @returns {{errors: string[], warnings: string[]}} */
export function validateUnit(unit, ref, { exists }) {
  const errors = [];
  if (unit.id !== ref.id) errors.push(`${ref.file}: el id '${unit.id}' no coincide con el índice ('${ref.id}')`);
  const qIds = unit.questions.map((q) => q.id);
  const lIds = unit.lessons.map((l) => l.id);
  for (const id of duplicateIds([...qIds, ...lIds])) errors.push(`${id}: id repetido`);
  for (const id of qIds) if (!new RegExp(`^${unit.id}-q\\d{3}$`).test(id)) errors.push(`${id}: formato de id incorrecto`);
  for (const id of lIds) if (!new RegExp(`^${unit.id}-l\\d{2}$`).test(id)) errors.push(`${id}: formato de id incorrecto`);
  for (const q of unit.questions) errors.push(...questionErrors(q));
  const qSet = new Set(qIds);
  for (const l of unit.lessons) errors.push(...lessonErrors(l, qSet));
  errors.push(...explainErrors(unit));
  if (unit.conceptMap && !exists(unit.conceptMap.src)) errors.push(`${unit.id}: no existe el mapa ${unit.conceptMap.src}`);

  const practiced = new Set(unit.lessons.filter((l) => l.kind === 'practice').flatMap((l) => l.questionIds ?? []));
  const warnings = qIds.filter((id) => !practiced.has(id)).map((id) => `${id}: no está en ninguna práctica`);
  for (const q of unit.questions) if (answerStandsOut(q)) warnings.push(`${q.id}: la opción buena se delata por ser mucho más larga`);
  const share = longestShare(unit.questions);
  if (share !== null && share > LONGEST_LIMIT) {
    warnings.push(`${unit.id}: la opción buena es la más larga en el ${Math.round(share * 100)} % de las preguntas de test (máximo ${LONGEST_LIMIT * 100} %)`);
  }
  return { errors, warnings };
}

/** La agenda: fechas bien escritas, módulos que existen y enlaces del plan que llevan a algo. */
export function validateAgenda(agenda, index) {
  const errors = [];
  const units = new Set(index.modules.flatMap((m) => m.units.filter((u) => u.file).map((u) => u.id)));
  const day = /^\d{4}-\d{2}-\d{2}$/;
  for (const d of agenda.deadlines ?? []) {
    if (!MODULES.includes(d.module)) errors.push(`${d.id}: módulo desconocido '${d.module}'`);
    if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(d.due ?? '')) errors.push(`${d.id}: 'due' debe ser YYYY-MM-DDTHH:mm`);
  }
  const route = (go) => {
    const [, kind, x, y] = go.split('/');
    if (kind === 'unidad') return units.has(x);
    if (kind !== 'quiz') return false;
    if (x === 'exam') return units.has(y);
    if (x === 'review') return true;
    return (x === 'sim' || x === 'misses') && (MODULES.includes(y) || (x === 'misses' && y === 'todo'));
  };
  let prev = '';
  for (const d of agenda.plan?.days ?? []) {
    if (!day.test(d.date) || d.date <= prev) errors.push(`plan ${d.date}: fecha mal escrita o fuera de orden`);
    prev = d.date;
    for (const it of d.items ?? []) {
      if (blank(it.t) || typeof it.min !== 'number') errors.push(`plan ${d.date}: cada tarea necesita 't' y 'min'`);
      if (it.go !== undefined && !route(it.go)) errors.push(`plan ${d.date}: el enlace '${it.go}' no lleva a nada`);
    }
  }
  return errors;
}

function main(dir) {
  const read = (rel) => JSON.parse(readFileSync(join(dir, rel), 'utf8'));
  const index = read('index.json');
  const problems = validateIndex(index).map((e) => `index.json: ${e}`);
  const allIds = [];
  for (const ref of index.modules.flatMap((m) => m.units).filter((u) => u.file)) {
    const unit = read(ref.file);
    const { errors, warnings } = validateUnit(unit, ref, { exists: (src) => existsSync(join(dir, src)) });
    problems.push(...errors.map((e) => `${ref.file}: ${e}`));
    for (const w of warnings) console.warn(`aviso ${ref.file}: ${w}`);
    allIds.push(...unit.questions.map((q) => q.id), ...unit.lessons.map((l) => l.id));
  }
  problems.push(...duplicateIds(allIds).map((id) => `${id}: id repetido entre unidades`));
  if (existsSync(join(dir, 'agenda.json'))) problems.push(...validateAgenda(read('agenda.json'), index).map((e) => `agenda.json: ${e}`));
  for (const p of problems) console.error(p);
  console.log(problems.length ? `${problems.length} errores` : 'Contenido válido');
  return problems.length ? 1 : 0;
}

if (resolve(process.argv[1] ?? '') === fileURLToPath(import.meta.url)) {
  process.exit(main(process.argv[2] ?? 'public/content'));
}
