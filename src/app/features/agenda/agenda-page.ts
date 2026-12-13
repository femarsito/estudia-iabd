import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { AgendaService, PlanDay, daysBetween, leftLabel, planKey, upcoming } from '../../core/agenda';
import { ProgressService } from '../../core/progress.service';
import { StudyStore } from '../../core/study.store';
import { Icon } from '../../shared/icon';

const DAY = new Intl.DateTimeFormat('es-ES', { weekday: 'short', day: 'numeric', month: 'short' });
const LONG = new Intl.DateTimeFormat('es-ES', { weekday: 'long', day: 'numeric', month: 'long' });
const URGENT_DAYS = 3;

function toDate(day: string): Date {
  const [y, m, d] = day.slice(0, 10).split('-').map(Number);
  return new Date(y, m - 1, d, 12);
}

interface PlanRow extends PlanDay {
  label: string;
  done: boolean[];
  past: boolean;
  today: boolean;
}

@Component({
  selector: 'app-agenda-page',
  imports: [Icon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    h1 { color: var(--on-page); font-size: 40px; }
    .checked { color: var(--on-page-soft); font-size: 15px; margin: var(--s1) 0 var(--s5); }
    .spread, .col { display: grid; gap: var(--s4); min-width: 0; }
    .leaf { display: grid; gap: var(--s4); }
    h2 { font-size: 24px; }
    .sub { color: var(--ink-soft); font-size: 15px; }
    .code { display: inline-grid; place-items: center; min-width: 44px; height: 26px; padding: 0 6px; border-radius: 6px; font-weight: 800; font-stretch: 85%; font-size: 13px; letter-spacing: 0.04em; color: #fff; }
    .code.ink { color: #121418; }

    /* Casillas del plan: botón grande, se marca y queda hecho. */
    .items { list-style: none; margin: 0; padding: 0; display: grid; gap: var(--s2); }
    .item {
      width: 100%; min-height: 52px; display: grid; grid-template-columns: 26px 1fr; gap: var(--s3); align-items: center;
      padding: var(--s3) var(--s4); text-align: left; font: inherit; font-size: 16px; line-height: 1.35; color: var(--ink);
      background: var(--leaf-solid); border: 0; border-radius: var(--radius-btn); box-shadow: inset 0 0 0 2px var(--rule); cursor: pointer;
      transition: box-shadow 120ms ease-out, transform 120ms ease-out;
    }
    .item:active:not(:disabled) { transform: scale(0.98); }
    @media (hover: hover) and (pointer: fine) { .item:hover:not(:disabled) { box-shadow: inset 0 0 0 2px color-mix(in srgb, var(--board) 60%, transparent); } }
    .box { width: 24px; height: 24px; border-radius: 6px; box-shadow: inset 0 0 0 2px var(--rule); display: grid; place-items: center; color: #fff; }
    .box app-icon { --icon-size: 18px; }
    .item:disabled { cursor: default; color: var(--ink-soft); }
    .item:disabled .box { background: var(--ok); box-shadow: none; animation: tick 200ms cubic-bezier(0.2, 0.9, 0.3, 1.3); }
    .item:disabled .txt { text-decoration: line-through; text-decoration-color: color-mix(in srgb, var(--ink-soft) 60%, transparent); }
    @keyframes tick { from { transform: scale(0.5); } to { transform: none; } }
    @media (prefers-reduced-motion: reduce) { .item:disabled .box { animation: none; } }
    .daytag { display: inline-flex; gap: 6px; align-items: center; padding: 2px 10px; border-radius: 999px; font-size: 13px; font-weight: 700; background: color-mix(in srgb, var(--board) 14%, transparent); color: var(--ink); }
    .today-head { display: flex; justify-content: space-between; align-items: baseline; gap: var(--s3); flex-wrap: wrap; }
    .today-head h2::first-letter { text-transform: uppercase; }
    .late { padding: var(--s3) var(--s4); border-radius: var(--radius); background: var(--ko-wash); box-shadow: inset 0 0 0 2px var(--ko); display: grid; gap: var(--s2); }
    .late strong { color: var(--ko-text); }

    /* Entregas */
    .due { list-style: none; margin: 0; padding: 0; display: grid; gap: var(--s3); }
    .due li { display: grid; grid-template-columns: auto 1fr; gap: var(--s2) var(--s3); align-items: center; padding: var(--s3) var(--s4); border-radius: var(--radius); box-shadow: inset 0 0 0 2px var(--rule); }
    .due li.urgent { box-shadow: inset 0 0 0 3px var(--ko); background: var(--ko-wash); }
    .due li.exam { box-shadow: inset 0 0 0 3px var(--board); }
    .due .t { font-weight: 800; font-stretch: 90%; font-size: 17px; line-height: 1.2; }
    .due .left { grid-column: 2; font-weight: 800; font-size: 15px; }
    .due li.urgent .left { color: var(--ko-text); }
    .due .when, .due .note { grid-column: 2 / -1; font-size: 14px; color: var(--ink-soft); }
    .due .note { color: var(--ink); }

    /* Plan completo */
    details { border-top: 1px solid var(--rule); }
    summary { min-height: 48px; display: flex; align-items: center; justify-content: space-between; gap: var(--s3); cursor: pointer; font-weight: 800; font-size: 17px; list-style: none; }
    summary::-webkit-details-marker { display: none; }
    summary::after { content: '+'; font-size: 22px; color: var(--ink-soft); }
    details[open] > summary::after { content: '−'; }
    summary small { margin-left: auto; color: var(--ink-soft); font-weight: 600; font-size: 14px; }
    .day { display: grid; gap: var(--s2); padding: var(--s3) 0; }
    .day h3 { display: flex; gap: var(--s2); align-items: center; font-size: 16px; font-weight: 800; }
    .day h3::first-letter { text-transform: uppercase; }
    .day.past h3 { color: var(--ink-soft); }
    .day.now h3 { color: var(--board); }

    .facts { margin: 0; padding-left: 1.2em; display: grid; gap: var(--s2); font-size: 16px; line-height: 1.45; }
    table { width: 100%; border-collapse: collapse; font-size: 15px; }
    th, td { text-align: left; padding: var(--s2) var(--s2) var(--s2) 0; border-bottom: 1px solid var(--rule); vertical-align: middle; }
    th { font-size: 13px; color: var(--ink-soft); font-weight: 700; }
  `,
  template: `
    <h1>Agenda</h1>
    @if (agenda(); as a) {
      <p class="checked">Fechas comprobadas en Moodle el {{ long(a.checked) }}. Hasta la fecha límite se puede entregar.</p>
      <div class="spread">
        <div class="col">
          <section class="leaf hinge" aria-labelledby="today-title">
            @if (todayRow(); as t) {
              <div class="today-head">
                <h2 id="today-title">{{ long(t.date) }}</h2>
                <span class="daytag">{{ t.free ? (t.rest ? 'Libre' : 'Día libre: sesión larga') : 'Trabajas: sesión corta' }}</span>
              </div>
              <ul class="items">
                @for (it of t.items; track $index) {
                  <li>
                    <button type="button" class="item" [disabled]="t.done[$index]" (click)="mark(t.date, $index)">
                      <span class="box">@if (t.done[$index]) { <app-icon name="check" /> }</span>
                      <span class="txt">{{ it }}</span>
                    </button>
                  </li>
                }
              </ul>
            } @else {
              <h2 id="today-title">Plan de estudio</h2>
              <p class="sub">{{ beforePlan() ? 'El plan empieza el ' + long(firstDay()) + '.' : 'El plan terminó. ¡A por los exámenes!' }}</p>
            }
            @if (lateItems().length) {
              <div class="late" role="status">
                <strong>Te quedan {{ lateItems().length }} cosas de días anteriores</strong>
                <ul class="items">
                  @for (l of lateItems(); track l.key) {
                    <li>
                      <button type="button" class="item" (click)="mark(l.date, l.i)">
                        <span class="box"></span><span class="txt">{{ l.text }} <small class="sub">({{ short(l.date) }})</small></span>
                      </button>
                    </li>
                  }
                </ul>
              </div>
            }
            <p class="sub">{{ a.plan.note }}</p>
          </section>

          <section class="leaf" aria-labelledby="due-title">
            <h2 id="due-title">Entregas y exámenes</h2>
            <ul class="due">
              @for (d of deadlines(); track d.id) {
                <li [class.urgent]="d.urgent" [class.exam]="d.exam">
                  <span class="code" [class.ink]="d.module === 'pia' || d.module === 'bda'" [style.background]="'var(--mod-' + d.module + ')'">{{ d.module.toUpperCase() }}</span>
                  <span class="t">{{ d.title }}</span>
                  <span class="left">{{ d.left }}</span>
                  <span class="when">{{ d.exam ? 'El' : 'Límite:' }} {{ short(d.due) }}, {{ d.due.slice(11) }}@if (d.optimal) { · óptima el {{ short(d.optimal) }} }</span>
                  @if (d.note) { <span class="note">{{ d.note }}</span> }
                </li>
              } @empty {
                <li><span class="t">No queda nada pendiente</span></li>
              }
            </ul>
          </section>
        </div>

        <div class="col">
          <section class="leaf" aria-labelledby="plan-title">
            <div>
              <h2 id="plan-title">Plan hasta febrero</h2>
              <p class="sub">Llevas {{ planDone() }} de {{ planTotal() }} tareas hechas. Cada una suma 20 puntos.</p>
            </div>
            <div>
              @for (w of weeks(); track w.label) {
                <details [open]="w.current">
                  <summary>{{ w.label }} <small>{{ w.done }}/{{ w.total }}</small></summary>
                  @for (d of w.days; track d.date) {
                    <div class="day" [class.past]="d.past" [class.now]="d.today">
                      <h3>{{ d.label }} @if (d.free) { <span class="daytag">{{ d.rest ? 'Libre' : 'Día libre' }}</span> }</h3>
                      <ul class="items">
                        @for (it of d.items; track $index) {
                          <li>
                            <button type="button" class="item" [disabled]="d.done[$index]" (click)="mark(d.date, $index)">
                              <span class="box">@if (d.done[$index]) { <app-icon name="check" /> }</span>
                              <span class="txt">{{ it }}</span>
                            </button>
                          </li>
                        }
                      </ul>
                    </div>
                  }
                </details>
              }
            </div>
          </section>

          <section class="leaf" aria-labelledby="exam-title">
            <h2 id="exam-title">Exámenes de febrero</h2>
            <p>{{ a.exams.summary }}</p>
            <table>
              <thead><tr><th scope="col">Módulo</th><th scope="col">Entra</th><th scope="col">Cuándo</th></tr></thead>
              <tbody>
                @for (m of a.exams.modules; track m.module) {
                  <tr>
                    <td><span class="code" [class.ink]="m.module === 'pia' || m.module === 'bda'" [style.background]="'var(--mod-' + m.module + ')'">{{ m.module.toUpperCase() }}</span></td>
                    <td>{{ m.units }}</td><td>{{ m.date }}</td>
                  </tr>
                }
              </tbody>
            </table>
            <ul class="facts">@for (f of a.exams.facts; track $index) { <li>{{ f }}</li> }</ul>
          </section>

          <section class="leaf" aria-labelledby="notes-title">
            <h2 id="notes-title">Lo que ha aclarado el profesorado</h2>
            <p class="sub">Lo que responden en los foros puede entrar en el examen.</p>
            <div>
              @for (n of a.notes; track n.module) {
                <details>
                  <summary><span class="code" [class.ink]="n.module === 'pia' || n.module === 'bda'" [style.background]="'var(--mod-' + n.module + ')'">{{ n.module.toUpperCase() }}</span> <small>{{ n.items.length }}</small></summary>
                  <ul class="facts">@for (it of n.items; track $index) { <li>{{ it }}</li> }</ul>
                  <p></p>
                </details>
              }
            </div>
          </section>
        </div>
      </div>
    } @else {
      <section class="leaf"><p>Cargando la agenda…</p></section>
    }
  `,
})
export class AgendaPage {
  private readonly service = inject(AgendaService);
  private readonly progress = inject(ProgressService);
  private readonly store = inject(StudyStore);
  protected readonly agenda = this.service.agenda;

  constructor() {
    void this.service.load();
  }

  private readonly rows = computed<PlanRow[]>(() => {
    const done = this.progress.progress().lessonsDone;
    const today = this.store.today();
    return (this.agenda()?.plan.days ?? []).map((d) => ({
      ...d,
      label: DAY.format(toDate(d.date)),
      done: d.items.map((_, i) => !!done[planKey(d.date, i)]),
      past: d.date < today,
      today: d.date === today,
    }));
  });

  protected readonly todayRow = computed(() => this.rows().find((r) => r.today));
  protected readonly firstDay = computed(() => this.rows()[0]?.date ?? '');
  protected readonly beforePlan = computed(() => this.store.today() < this.firstDay());
  protected readonly lateItems = computed(() =>
    this.rows()
      .filter((r) => r.past && !r.rest)
      .flatMap((r) => r.items.map((text, i) => ({ text, i, date: r.date, key: planKey(r.date, i), done: r.done[i] })))
      .filter((x) => !x.done),
  );
  protected readonly planTotal = computed(() => this.rows().reduce((n, r) => n + r.items.length, 0));
  protected readonly planDone = computed(() => this.rows().reduce((n, r) => n + r.done.filter(Boolean).length, 0));

  /** Semanas de lunes a domingo; la de hoy sale abierta. */
  protected readonly weeks = computed(() => {
    const weeks: { label: string; days: PlanRow[]; current: boolean; done: number; total: number }[] = [];
    for (const r of this.rows()) {
      const monday = (toDate(r.date).getDay() + 6) % 7 === 0;
      if (monday || !weeks.length) weeks.push({ label: `Semana del ${DAY.format(toDate(r.date)).replace(/^\w+\.?,?\s*/, '')}`, days: [], current: false, done: 0, total: 0 });
      const w = weeks[weeks.length - 1];
      w.days.push(r);
      w.current ||= r.today;
      w.done += r.done.filter(Boolean).length;
      w.total += r.items.length;
    }
    if (!weeks.some((w) => w.current) && weeks.length) (this.beforePlan() ? weeks[0] : weeks[weeks.length - 1]).current = true;
    return weeks;
  });

  protected readonly deadlines = computed(() => {
    const today = this.store.today();
    return upcoming(this.agenda()?.deadlines ?? [], today).map((d) => {
      const days = daysBetween(today, d.due);
      return { ...d, left: leftLabel(days), urgent: !d.exam && days <= URGENT_DAYS };
    });
  });

  protected short(day: string): string {
    return DAY.format(toDate(day));
  }

  protected long(day: string): string {
    return LONG.format(toDate(day));
  }

  protected mark(date: string, i: number): void {
    this.progress.completeLesson(planKey(date, i));
  }
}
