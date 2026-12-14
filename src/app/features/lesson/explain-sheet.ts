import { ChangeDetectionStrategy, Component, ElementRef, afterNextRender, input, output, viewChild } from '@angular/core';
import { Explain } from '../../core/models';
import { Icon } from '../../shared/icon';
import { RichTextPipe } from '../../shared/rich-text';

/** Hoja con la explicación de un término: qué es, un ejemplo y el paso a paso con cajitas. */
@Component({
  selector: 'app-explain-sheet',
  imports: [Icon, RichTextPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    dialog {
      border: 0; padding: 0; color: var(--ink); background: var(--leaf-solid);
      width: 100%; max-width: 100%; max-height: 88dvh; margin: auto 0 0;
      border-radius: var(--radius) var(--radius) 0 0; box-shadow: var(--shadow-leaf);
      overscroll-behavior: contain;
    }
    dialog::backdrop { background: rgb(11 12 16 / 0.55); }
    @media (min-width: 900px) {
      dialog { margin: auto; max-width: 640px; border-radius: var(--radius); }
    }
    .in { display: grid; gap: var(--s4); padding: var(--s4) var(--s5) calc(var(--s5) + env(safe-area-inset-bottom)); }
    header { display: flex; align-items: flex-start; gap: var(--s3); }
    h2 { flex: 1; margin: 0; padding-top: 10px; font-size: 20px; line-height: 1.25; overflow-wrap: anywhere; }
    h2 code { font-weight: 700; }
    .close {
      flex: none; width: 44px; height: 44px; margin-right: calc(-1 * var(--s2)); display: grid; place-items: center;
      border: 0; border-radius: var(--radius-btn); background: transparent; color: var(--ink); cursor: pointer;
    }
    .what { font-family: var(--font-read); font-size: 19px; line-height: 1.55; }
    h3 { margin: 0; font-size: 17px; font-weight: 800; font-stretch: 85%; }
    section { display: grid; gap: var(--s2); min-width: 0; }
    pre { margin: 0; padding: var(--s3) var(--s4); background: #121418; color: #eef0f5; border-radius: var(--radius); overflow-x: auto; font-size: 14px; line-height: 1.5; }
    ol { margin: 0; padding: 0; list-style: none; display: grid; gap: var(--s4); }
    li { display: grid; gap: var(--s2); min-width: 0; }
    .boxes { display: flex; flex-wrap: wrap; gap: var(--s1); }
    .box { display: grid; justify-items: center; gap: 2px; }
    .box span {
      min-width: 40px; padding: var(--s2) var(--s3); border-radius: 4px; text-align: center;
      font-family: ui-monospace, 'Cascadia Mono', Consolas, monospace; font-size: 15px;
      box-shadow: inset 0 0 0 2px var(--rule); background: var(--leaf-solid);
    }
    .box.mark span { box-shadow: inset 0 0 0 3px var(--board); background: color-mix(in srgb, var(--board) 14%, var(--leaf-solid)); font-weight: 700; }
    .box small { font-size: 12px; color: var(--ink-soft); font-variant-numeric: tabular-nums; }
  `,
  template: `
    <dialog #dlg [attr.aria-labelledby]="'explain-title'" (close)="closed.emit()" (click)="backdrop($event)">
      <div class="in">
        <header>
          <h2 id="explain-title"><code>{{ explain().term }}</code></h2>
          <button class="close" type="button" (click)="dlg.close()" aria-label="Cerrar"><app-icon name="cross" /></button>
        </header>
        <div class="what rich" [innerHTML]="explain().what | richText"></div>
        @if (explain().example; as code) {
          <section>
            <h3>Ejemplo</h3>
            <pre><code>{{ code }}</code></pre>
          </section>
        }
        @if (explain().steps?.length) {
          <section>
            <h3>Paso a paso</h3>
            <ol>
              @for (s of explain().steps; track $index) {
                <li>
                  <div class="rich" [innerHTML]="s.say | richText"></div>
                  @if (s.boxes?.length) {
                    <div class="boxes">
                      @for (b of s.boxes; track $index) {
                        <div class="box" [class.mark]="s.mark?.includes($index)">
                          <span>{{ b }}</span><small>{{ $index }}</small>
                        </div>
                      }
                    </div>
                  }
                </li>
              }
            </ol>
          </section>
        }
      </div>
    </dialog>
  `,
})
export class ExplainSheet {
  readonly explain = input.required<Explain>();
  readonly closed = output<void>();
  private readonly dlg = viewChild.required<ElementRef<HTMLDialogElement>>('dlg');

  constructor() {
    // shortcut: el entorno de tests (jsdom) no tiene showModal; ahí basta con pintar el contenido.
    afterNextRender(() => this.dlg().nativeElement.showModal?.());
  }

  /** Un toque fuera de la hoja (en el fondo oscuro) la cierra. */
  protected backdrop(e: MouseEvent): void {
    if (e.target === this.dlg().nativeElement) this.dlg().nativeElement.close();
  }
}
