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
    :host { display: flex; align-items: stretch; gap: var(--s2); border-radius: var(--radius-btn); background: var(--leaf-solid); box-shadow: inset 0 0 0 2px var(--rule); }
    :host(.done) { background: color-mix(in srgb, var(--ok) 8%, var(--leaf-solid)); box-shadow: inset 0 0 0 2px color-mix(in srgb, var(--ok) 40%, transparent); }
    button {
      flex: 1; min-width: 0; min-height: 52px; display: grid; grid-template-columns: 26px 1fr; gap: var(--s3); align-items: center;
      padding: var(--s3) 0 var(--s3) var(--s4); text-align: left; font: inherit; font-size: 16px; line-height: 1.35; color: var(--ink);
      background: none; border: 0; border-radius: var(--radius-btn); cursor: pointer; transition: transform 120ms ease-out;
    }
    button:active { transform: scale(0.98); }
    .box { width: 24px; height: 24px; border-radius: 6px; box-shadow: inset 0 0 0 2px var(--ink-soft); display: grid; place-items: center; color: #fff; }
    .box app-icon { --icon-size: 18px; }
    :host(.done) .box { background: var(--ok); box-shadow: none; animation: tick 200ms cubic-bezier(0.2, 0.9, 0.3, 1.3); }
    :host(.done) .txt { color: var(--ink-soft); text-decoration: line-through; text-decoration-color: color-mix(in srgb, var(--ink-soft) 60%, transparent); }
    .meta { display: block; margin-top: 2px; font-size: 13px; font-weight: 700; color: var(--ink-soft); text-decoration: none; }
    @keyframes tick { from { transform: scale(0.5); } to { transform: none; } }
    @media (prefers-reduced-motion: reduce) { :host(.done) .box { animation: none; } button:active { transform: none; } }
    a.go {
      flex: none; display: inline-flex; align-items: center; gap: 2px; padding: 0 var(--s3); min-width: 56px; justify-content: center;
      font-weight: 800; font-size: 15px; color: var(--board); text-decoration: none; border-left: 1px solid var(--rule);
    }
    a.go app-icon { --icon-size: 18px; }
    @media (hover: hover) and (pointer: fine) { a.go:hover { background: color-mix(in srgb, var(--board) 8%, transparent); } }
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
