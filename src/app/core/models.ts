export type ModuleId = 'bda' | 'mia' | 'pia' | 'saa' | 'sbd';

export interface ContentIndex {
  /** Fecha (YYYY-MM-DD) de la última actualización del contenido. */
  updated?: string;
  modules: ModuleInfo[];
}

export interface ModuleInfo {
  id: ModuleId;
  code: string;
  name: string;
  color: string;
  units: UnitRef[];
}

/** Sin `file`, la unidad sale como «próximamente». */
export interface UnitRef {
  id: string;
  number: number;
  title: string;
  file?: string;
  /** En qué examen presencial entra: el parcial opcional de febrero o el de junio. */
  exam?: 'feb' | 'jun';
}

export interface Unit {
  id: string;
  moduleId: ModuleId;
  number: number;
  title: string;
  conceptMap?: { src: string; credit: string };
  lessons: Lesson[];
  questions: Question[];
  /** Glosario: el `código` o la **negrita** con este texto se puede tocar para ver la explicación. */
  explain?: Explain[];
}

export interface Explain {
  term: string;
  what: string;
  example?: string;
  steps?: ExplainStep[];
}

/** Un momento del paso a paso: qué pasa y, si hace falta, la fila de cajitas con las resaltadas en `mark`. */
export interface ExplainStep {
  say: string;
  boxes?: string[];
  mark?: number[];
}

export type LessonKind = 'read' | 'practice' | 'pc';

export interface Lesson {
  id: string;
  kind: LessonKind;
  title: string;
  section: string;
  cards?: Card[];
  questionIds?: string[];
  steps?: PcStep[];
}

export interface Card {
  title?: string;
  body: string;
  /** Código que acompaña a la tarjeta. */
  code?: string;
  /** Lo que sale al ejecutar `code`. */
  output?: string;
  /** El código se puede editar y ejecutar en la app (Python, con Pyodide). */
  run?: boolean;
  /** Id de una pregunta de la unidad que se hace justo después de la tarjeta. */
  check?: string;
}

export interface PcStep {
  where: string;
  text: string;
  code?: string;
  expected?: string;
}

interface QBase {
  id: string;
  prompt: string;
  code?: string;
  explanation: string;
  source: string;
  difficulty: 1 | 2 | 3;
}

export interface ChoiceQ extends QBase {
  type: 'choice';
  options: string[];
  answer: number;
}

export interface TrueFalseQ extends QBase {
  type: 'truefalse';
  answer: boolean;
}

export interface MatchQ extends QBase {
  type: 'match';
  pairs: [string, string][];
}

export interface OrderQ extends QBase {
  type: 'order';
  steps: string[];
}

/** Completa el código: `code` lleva un único hueco ___ y `answer` las formas aceptadas. */
export interface FillQ extends QBase {
  type: 'fill';
  code: string;
  answer: string[];
}

export type Question = ChoiceQ | TrueFalseQ | MatchQ | OrderQ | FillQ;

export interface AnswerRecord {
  q: string;
  ok: boolean;
  at: number;
  ms: number;
}

export interface Settings {
  goalMinutes: 5 | 10 | 15;
  theme: 'system' | 'light' | 'dark';
}

export interface Progress {
  version: 1;
  answers: AnswerRecord[];
  lessonsDone: Record<string, number>;
  flags: Record<string, { at: number; note?: string }>;
  settings: Settings;
  /** Cuándo se cambiaron por última vez los ajustes; al unir dos progresos gana el más reciente. */
  settingsAt?: number;
  /** Casillas del plan de estudio. Se pueden desmarcar: al unir dos progresos gana el cambio más reciente. */
  plan?: Record<string, PlanMark>;
}

export interface PlanMark {
  done: boolean;
  at: number;
}

export interface QuestionState {
  box: 1 | 2 | 3 | 4 | 5;
  due: string;
  lastAt: number;
  lastOk: boolean;
}
