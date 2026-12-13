import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { RouterLink } from '@angular/router';
import { PlanItem } from '../../core/agenda';
import { Icon } from '../../shared/icon';

/** Una tarea del plan: se marca y se desmarca con un toque, y «Ir» lleva a donde se hace. */
@Component({
  selector: 'app-plan-item',
  imports: [RouterLink, Icon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    /* Fila plana dentro de la hoja: la separa una raya, no una caja. */
    :host { display: flex; align-items: stretch; gap: var(--s2); }
    button {
      flex: 1; min-width: 0; min-height: 52px; display: grid; grid-template-columns: 26px 1fr; gap: var(--s3); align-items: center;
      padding: var(--s3) 0; text-align: left; font: inherit; font-size: 16px; line-height: 1.35; color: var(--ink);
      background: none; border: 0; border-radius: var(--radius-btn); cursor: pointer;
    }
    .box { width: 24px; height: 24px; border-radius: 6px; box-shadow: inset 0 0 0 2px var(--ink-soft); display: grid; place-items: center; transition: transform var(--hinge); }
    button:active .box { transform: scale(0.85); }
    .box app-icon { --icon-size: 18px; }
    /* Hecho: la casilla se rellena con el color del módulo, como las fichas marcadas de los tests. */
    :host(.done) .box { background: var(--board); color: var(--on-board); box-shadow: none; }
    :host(.done) .txt { color: var(--ink-soft); text-decoration: line-through; text-decoration-color: color-mix(in srgb, var(--ink-soft) 60%, transparent); }
    .meta { display: block; margin-top: 2px; font-size: 13px; font-weight: 700; color: var(--ink-soft); font-variant-numeric: tabular-nums; }
    @media (prefers-reduced-motion: reduce) { .box { transition: none; } button:active .box { transform: none; } }
    a.go {
      flex: none; align-self: center; display: inline-flex; align-items: center; gap: 2px; min-height: 44px; padding: 0 var(--s3);
      font-weight: 800; font-size: 15px; color: var(--ink); text-decoration: none; border-radius: var(--radius-btn);
      box-shadow: inset 0 0 0 2px color-mix(in srgb, var(--board) 70%, transparent);
    }
    a.go app-icon { --icon-size: 18px; }
    a.go:active { background: color-mix(in srgb, var(--board) 16%, transparent); }
    @media (hover: hover) and (pointer: fine) { a.go:hover { background: color-mix(in srgb, var(--board) 12%, transparent); } }
  `,
  host: { '[class.done]': 'done()' },
  template: `
    <button type="button" [attr.aria-pressed]="done()" (click)="toggle.emit()">
      <span class="box" aria-hidden="true">@if (done()) { <app-icon name="check" /> }</span>
      <span class="txt">{{ item().t }}
        @if (item().min || late()) {
          <span class="meta">@if (item().min) { {{ item().min }} min }@if (late()) { · del {{ late() }} }</span>
        }
      </span>
    </button>
    @if (item().go) {
      <a class="go" [routerLink]="item().go" [attr.aria-label]="'Ir: ' + item().t">Ir <app-icon name="arrow" /></a>
    }
  `,
})
export class PlanItemView {
  readonly item = input.required<PlanItem>();
  readonly done = input(false);
  /** Fecha corta si la tarea es de un día que ya pasó. */
  readonly late = input('');
  readonly toggle = output<void>();
}
