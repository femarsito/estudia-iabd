import { ChangeDetectionStrategy, Component, computed, effect, inject, input, signal, untracked } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { Title } from '@angular/platform-browser';
import { StudyStore } from '../../core/study.store';
import { Icon } from '../../shared/icon';
import { RichTermsPipe } from '../../shared/rich-text';
import { ExplainSheet } from './explain-sheet';
import { CardCheck } from './card-check';
import { RunnableCode } from '../../shared/runnable-code';
import { lessonLink } from '../../shared/lesson-meta';
import { Card, Explain, PcStep } from '../../core/models';

const cardKey = (lessonId: string) => `estudia-iabd:tarjeta:${lessonId}`;

/** Lecciones «Lee» (tarjetas) y «En el PC» (pasos). Las prácticas van por el test. */
@Component({
  selector: 'app-lesson-page',
  imports: [RouterLink, Icon, RichTermsPipe, ExplainSheet, CardCheck, RunnableCode],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '(document:keydown)': 'onKey($event)' },
  styles: `
    .top { display: flex; align-items: center; gap: var(--s3); color: var(--on-page); margin-bottom: var(--s4); }
    .top a { color: inherit; display: inline-flex; padding: var(--s2); margin-left: calc(-1 * var(--s2)); }
    .progress { flex: 1; display: grid; grid-auto-flow: column; gap: 4px; }
    .progress i { height: 6px; border-radius: 3px; background: color-mix(in srgb, var(--on-page) 30%, transparent); }
    .progress i.on { background: var(--on-page); }
    .leaf { min-height: 56dvh; display: flex; flex-direction: column; gap: var(--s4); }
    /* El navegador conserva el desplazamiento vertical; el horizontal pasa la tarjeta. */
    article.cards { touch-action: pan-y; }
    h1 { font-size: clamp(26px, 6.5vw, 36px); }
    .card-body { font-family: var(--font-read); font-size: 19px; line-height: 1.6; max-width: 62ch; }
    .map { display: block; border-radius: var(--radius); overflow: hidden; box-shadow: inset 0 0 0 1px var(--rule); }
    .map img { display: block; width: 100%; height: auto; }
    .credit { font-size: 13px; color: var(--ink-soft); }
    .actions { margin-top: auto; display: flex; gap: var(--s3); }
    .actions .btn { flex: 1; }
    .pc-note { display: flex; gap: var(--s3); align-items: center; padding: var(--s3) var(--s4); border-radius: var(--radius); background: color-mix(in srgb, var(--board) 14%, transparent); font-weight: 700; }
    ol.steps { margin: 0; padding: 0; list-style: none; counter-reset: step; display: grid; gap: var(--s5); }
    ol.steps li { counter-increment: step; display: grid; gap: var(--s2); }
    .step-head { display: flex; gap: var(--s3); align-items: baseline; }
    .num { flex: none; width: 28px; height: 28px; border-radius: 50%; display: grid; place-items: center; background: var(--board); color: var(--on-board); font-weight: 800; font-size: 15px; }
    pre { margin: 0; padding: var(--s3) var(--s4); background: #121418; color: #eef0f5; border-radius: var(--radius); overflow-x: auto; font-size: 14px; line-height: 1.5; }
    .code { display: grid; gap: var(--s1); min-width: 0; }
    .copy { justify-self: end; min-height: 44px; padding: 0 var(--s3); font-size: 14px; background: #2a2e37; color: #fff; border: 0; border-radius: 6px; display: inline-flex; gap: 6px; align-items: center; cursor: pointer; }
    .expected { font-size: 15px; color: var(--ink-soft); }
    .expected strong { color: var(--ink); }
    .card-code { display: grid; gap: var(--s2); min-width: 0; }
    .card-code .out { margin: 0; display: grid; gap: var(--s1); font-size: 15px; color: var(--ink-soft); }
    .card-code .out pre { background: color-mix(in srgb, var(--ink) 7%, transparent); color: var(--ink); }
  `,
  template: `
    @if (lesson(); as l) {
      <div class="top">
        <a [routerLink]="['/unidad', unitId()]" aria-label="Volver a la unidad"><app-icon name="back" /></a>
        @if (l.kind === 'read') {
          <div class="progress" aria-hidden="true">
            @for (c of l.cards; track $index) { <i [class.on]="$index <= page()"></i> }
          </div>
        }
      </div>

      @if (l.kind === 'read' && card(); as c) {
        <article class="leaf hinge cards" (pointerdown)="swipeStart($event)" (pointerup)="swipeEnd($event)" [attr.aria-label]="'Tarjeta ' + (page() + 1) + ' de ' + l.cards!.length">
          <h1>{{ c.title || l.title }}</h1>
          @if (page() === 0 && conceptMap(); as map) {
            <a class="map" [href]="'content/' + map.src" target="_blank" rel="noopener">
              <img [src]="'content/' + map.src" alt="Mapa conceptual de la unidad (se abre en grande)" loading="lazy" />
            </a>
            <p class="credit">{{ map.credit }}</p>
          }
          <div class="card-body rich" (click)="openExplain($event)" [innerHTML]="c.body | richTerms: terms()"></div>
          @if (c.code && c.run) {
            <!-- Uno nuevo por tarjeta: si no, lo que salió en la anterior se quedaría en esta. -->
            @for (x of [c]; track x) { <app-runnable-code [code]="c.code" [expected]="c.output" /> }
          } @else if (c.code) {
            <div class="card-code">
              <pre><code>{{ c.code }}</code></pre>
              @if (c.output) { <div class="out"><strong>Sale:</strong><pre><code>{{ c.output }}</code></pre></div> }
            </div>
          }
          @if (checkOf(c); as q) {
            @for (x of [q]; track x.id) { <app-card-check [question]="x" [answered]="answeredHere" /> }
          }
          <div class="actions">
            @if (page() > 0) { <button class="btn btn--ghost" type="button" (click)="goTo(page() - 1)"><app-icon name="back" /> Atrás</button> }
            @if (page() < l.cards!.length - 1) {
              <button class="btn" type="button" (click)="goTo(page() + 1)">Siguiente <app-icon name="arrow" /></button>
            } @else {
              <button class="btn" type="button" (click)="finish()">Hecho <app-icon name="check" /></button>
            }
          </div>
        </article>
      }

      @if (l.kind === 'pc') {
        <article class="leaf hinge">
          <h1>{{ l.title }}</h1>
          <p class="pc-note"><app-icon name="pc" /> Esto se hace en el ordenador.</p>
          <ol class="steps">
            @for (s of l.steps; track $index) {
              <li>
                <div class="step-head">
                  <span class="num" aria-hidden="true">{{ $index + 1 }}</span>
                  <div>
                    <div class="rich" (click)="openExplain($event)" [innerHTML]="stepText(l.steps!, $index) | richTerms: terms()"></div>
                  </div>
                </div>
                @if (s.code) {
                  <div class="code">
                    <button class="copy" type="button" (click)="copy(s.code, $index)">
                      <app-icon name="copy" /> {{ copied() === $index ? 'Copiado' : 'Copiar' }}
                    </button>
                    <pre><code>{{ s.code }}</code></pre>
                  </div>
                }
                @if (s.expected) { <p class="expected"><strong>Debería salir:</strong> {{ s.expected }}</p> }
              </li>
            }
          </ol>
          <div class="actions">
            <button class="btn" type="button" (click)="finish()">Hecho <app-icon name="check" /></button>
          </div>
        </article>
      }
      @if (explaining(); as x) { <app-explain-sheet [explain]="x" (closed)="explaining.set(null)" /> }
    } @else if (store.index()) {
      <section class="leaf"><p>No se puede cargar esta lección. Si estás sin conexión, ábrela una vez con internet.</p></section>
    }
  `,
})
export class LessonPage {
  readonly lessonId = input.required<string>();
  protected readonly store = inject(StudyStore);
  private readonly router = inject(Router);
  private readonly title = inject(Title);

  /** Tarjeta actual, en la dirección (?t=2): atrás del navegador y el gesto del iPad vuelven a la anterior. */
  readonly t = input<string>();
  protected readonly copied = signal<number | null>(null);
  protected readonly lesson = computed(() => this.store.lesson(this.lessonId()));
  protected readonly page = computed(() => {
    const n = Number(this.t() ?? 0);
    const last = (this.lesson()?.cards?.length ?? 1) - 1;
    return Number.isInteger(n) ? Math.min(Math.max(n, 0), last) : 0;
  });
  private swipeFrom: { x: number; y: number } | null = null;
  protected readonly unitId = computed(() => this.store.unitOfLesson(this.lessonId())?.id ?? '');
  /** Términos del glosario de la unidad: en las tarjetas y pasos se pueden tocar. */
  protected readonly terms = computed(() => this.store.unitOfLesson(this.lessonId())?.explain?.map((e) => e.term) ?? []);
  protected readonly explaining = signal<Explain | null>(null);
  /** Preguntas intercaladas ya contestadas en esta visita a la lección. */
  protected readonly answeredHere = new Set<string>();
  protected readonly card = computed(() => this.lesson()?.cards?.[this.page()]);
  protected readonly conceptMap = computed(() => {
    const unit = this.store.unitOfLesson(this.lessonId());
    return unit?.lessons[0]?.id === this.lessonId() ? unit.conceptMap : undefined;
  });

  constructor() {
    effect(() => {
      const l = this.lesson();
      if (l?.kind === 'practice') this.router.navigate(lessonLink(l), { replaceUrl: true });
    });
    effect(() => {
      const unit = this.store.unitOfLesson(this.lessonId());
      if (unit) this.store.board.set(unit.moduleId);
      const l = this.lesson();
      if (l) this.title.setTitle(`${l.title} · Estudia IABD`);
    });
    // Al entrar, la dirección pasa a llevar la tarjeta (la última vista si la lección quedó a medias).
    // Así nunca queda en el historial una entrada sin ?t= que, al volver atrás, saltaría a la tarjeta guardada.
    effect(() => {
      const id = this.lessonId();
      if (this.t() !== undefined || this.lesson()?.kind !== 'read') return;
      const saved = Number(localStorage.getItem(cardKey(id))) || 0;
      untracked(() => this.router.navigate([], { queryParams: { t: saved }, replaceUrl: true }));
    });
    effect(() => {
      if (this.lesson()?.kind === 'read' && this.t() !== undefined) localStorage.setItem(cardKey(this.lessonId()), String(this.page()));
    });
  }

  protected goTo(n: number): void {
    const last = (this.lesson()?.cards?.length ?? 1) - 1;
    if (n < 0 || n > last || n === this.page()) return;
    this.router.navigate([], { queryParams: { t: n } });
  }

  protected onKey(e: KeyboardEvent): void {
    if (this.explaining() || this.lesson()?.kind !== 'read' || e.altKey || e.ctrlKey || e.metaKey) return;
    if (e.target instanceof Element && e.target.closest('input, textarea, select')) return;
    if (e.key === 'ArrowRight') this.goTo(this.page() + 1);
    if (e.key === 'ArrowLeft') this.goTo(this.page() - 1);
  }

  protected checkOf(c: Card) {
    return c.check ? this.store.question(c.check) : undefined;
  }

  /** Los términos son botones dentro del HTML del contenido: se escucha el clic en su bloque. */
  protected openExplain(e: Event): void {
    const button = e.target instanceof Element ? e.target.closest<HTMLElement>('button.explain') : null;
    const explain = button && this.store.unitOfLesson(this.lessonId())?.explain?.[Number(button.dataset['term'])];
    if (explain) this.explaining.set(explain);
  }

  protected swipeStart(e: PointerEvent): void {
    this.swipeFrom = e.pointerType === 'mouse' ? null : { x: e.clientX, y: e.clientY };
  }

  /** Deslizar a la izquierda pasa a la siguiente tarjeta y a la derecha vuelve; solo si el gesto es claramente horizontal. */
  protected swipeEnd(e: PointerEvent): void {
    const from = this.swipeFrom;
    this.swipeFrom = null;
    if (!from) return;
    const dx = e.clientX - from.x;
    if (Math.abs(dx) < 70 || Math.abs(dx) < 2 * Math.abs(e.clientY - from.y)) return;
    this.goTo(this.page() + (dx < 0 ? 1 : -1));
  }

  /** La herramienta se nombra dentro de la frase y solo cuando cambia: «En Colab, abre un cuaderno…». */
  protected stepText(steps: PcStep[], i: number): string {
    const s = steps[i];
    if (i > 0 && steps[i - 1].where === s.where) return s.text;
    return `En ${s.where}, ${s.text.charAt(0).toLowerCase()}${s.text.slice(1)}`;
  }

  protected async copy(code: string, i: number): Promise<void> {
    try {
      await navigator.clipboard.writeText(code);
      this.copied.set(i);
    } catch {
      // Sin permiso de portapapeles: el código sigue visible para copiarlo a mano.
      this.copied.set(null);
    }
  }

  protected finish(): void {
    localStorage.removeItem(cardKey(this.lessonId()));
    this.store.progress.completeLesson(this.lessonId());
    const next = this.store.lessonAfter(this.lessonId());
    this.router.navigate(next ? lessonLink(next) : ['/unidad', this.unitId()]);
  }
}
