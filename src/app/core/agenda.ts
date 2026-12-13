import { Injectable, inject, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';
import { ModuleId, Progress } from './models';
import { planDone } from './stats';

/** «mié, 16 dic, 23:55» */
const DUE = new Intl.DateTimeFormat('es-ES', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
export const URGENT_DAYS = 3;

export interface Deadline {
  id: string;
  module: ModuleId;
  title: string;
  /** Fecha y hora local, YYYY-MM-DDTHH:mm. */
  due: string;
  optimal?: string;
  exam?: boolean;
  note?: string;
}

export interface PlanItem {
  t: string;
  /** Minutos que lleva, más o menos. */
  min: number;
  /** Ruta de la app que lleva justo a lo que hay que hacer. */
  go?: string;
}

export interface PlanDay {
  date: string;
  /** Día sin trabajo: fin de semana, festivo o vacaciones. */
  free?: boolean;
  rest?: boolean;
  items: PlanItem[];
}

export interface Agenda {
  checked: string;
  deadlines: Deadline[];
  exams: { summary: string; facts: string[]; modules: { module: ModuleId; units: string; date: string }[] };
  notes: { module: ModuleId; items: string[] }[];
  plan: { note: string; days: PlanDay[] };
}

/** Días naturales de `from` a `to` (YYYY-MM-DD); negativo si ya pasó. */
export function daysBetween(from: string, to: string): number {
  const at = (d: string) => {
    const [y, m, day] = d.slice(0, 10).split('-').map(Number);
    return Date.UTC(y, m - 1, day);
  };
  return Math.round((at(to) - at(from)) / 86_400_000);
}

/** Entregas que aún no han vencido, de la más cercana a la más lejana. */
export function upcoming(deadlines: Deadline[], today: string): Deadline[] {
  return deadlines.filter((d) => daysBetween(today, d.due) >= 0).sort((a, b) => a.due.localeCompare(b.due));
}

export function leftLabel(days: number): string {
  if (days === 0) return 'Hoy';
  if (days === 1) return 'Mañana';
  return `Faltan ${days} días`;
}

/** Clave de una casilla dentro de `progress.plan`: con el texto y no la posición, para que meter una tarea en un día no mueva las marcas a otra. */
export const planKey = (date: string, item: PlanItem) => `plan:${date}:${item.t}`;

export interface AgendaCard {
  title: string;
  sub: string;
  badge: string | number;
  urgent: boolean;
}

/** La tarjeta de Inicio: la entrega que corre prisa (3 días o menos) o, si no, lo que queda del plan de hoy. */
export function agendaCard(a: Agenda, today: string, p: Progress): AgendaCard | null {
  const due = upcoming(a.deadlines, today).find((d) => !d.exam);
  const days = due ? daysBetween(today, due.due) : Infinity;
  const plan = a.plan.days.find((d) => d.date === today);
  if (due && (days <= URGENT_DAYS || !plan)) {
    return { title: `${due.module.toUpperCase()}: ${due.title}`, sub: `${leftLabel(days)} · límite el ${DUE.format(new Date(due.due))}`, badge: days, urgent: days <= URGENT_DAYS };
  }
  if (!plan) return null;
  const pending = plan.items.filter((it) => !planDone(p, planKey(today, it)));
  const n = plan.items.length;
  return {
    title: 'Plan de hoy',
    sub: pending.length ? pending[0].t : n ? 'Hecho. Mañana más.' : 'Hoy toca descansar.',
    badge: pending.length ? `${n - pending.length}/${n}` : '✓',
    urgent: false,
  };
}

@Injectable({ providedIn: 'root' })
export class AgendaService {
  private readonly http = inject(HttpClient);
  readonly agenda = signal<Agenda | null>(null);
  private loading?: Promise<void>;

  load(): Promise<void> {
    this.loading ??= firstValueFrom(this.http.get<Agenda>('content/agenda.json'))
      .then((a) => this.agenda.set(a))
      .catch(() => {
        this.loading = undefined;
      });
    return this.loading;
  }
}
