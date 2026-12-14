import { ChangeDetectionStrategy, Component, inject, input, linkedSignal, signal } from '@angular/core';
import { PythonRunner, RunResult } from '../core/python-runner';
import { Icon } from './icon';

/** «Pruébalo»: el código de la tarjeta se puede cambiar y ejecutar con Python dentro de la app. */
@Component({
  selector: 'app-runnable-code',
  imports: [Icon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    :host { display: grid; gap: var(--s2); min-width: 0; }
    .editor {
      display: block; width: 100%; box-sizing: border-box; resize: vertical; min-height: 3lh;
      margin: 0; padding: var(--s3) var(--s4); border: 0; border-radius: var(--radius);
      background: #121418; color: #eef0f5; caret-color: #eef0f5; tab-size: 4;
      font-family: ui-monospace, 'Cascadia Mono', Consolas, monospace; font-size: 15px; line-height: 1.5;
      field-sizing: content; white-space: pre; overflow-x: auto;
    }
    .editor:focus-visible { outline: 3px solid var(--board); outline-offset: 2px; }
    .bar { display: flex; gap: var(--s2); align-items: center; flex-wrap: wrap; }
    .bar .btn { min-height: 44px; font-size: 17px; padding: 0 var(--s4); }
    .hint { font-size: 14px; color: var(--ink-soft); }
    .result {
      margin: 0; padding: var(--s3) var(--s4); border-radius: var(--radius); overflow-x: auto;
      background: color-mix(in srgb, var(--ink) 7%, transparent); font-size: 15px; line-height: 1.5; white-space: pre-wrap;
    }
    .result.error { background: var(--ko-wash); box-shadow: inset 0 0 0 2px var(--ko); }
    .label { font-size: 14px; font-weight: 800; font-stretch: 88%; color: var(--ink-soft); }
  `,
  template: `
    <textarea class="editor" aria-label="Código que puedes cambiar" spellcheck="false" autocapitalize="off" autocomplete="off"
              [value]="draft()" (input)="draft.set($any($event.target).value)"></textarea>
    <div class="bar">
      <button class="btn" type="button" data-action="run" [disabled]="running()" (click)="run()">
        <app-icon name="play" /> {{ running() ? (started() ? 'Ejecutando…' : 'Preparando Python…') : 'Ejecutar' }}
      </button>
      @if (draft() !== code()) {
        <button class="btn btn--ghost" type="button" data-action="reset" (click)="draft.set(code())"><app-icon name="repeat" /> Volver al original</button>
      }
    </div>
    @if (result(); as r) {
      <div role="status">
        <span class="label">{{ r.ok ? 'Sale:' : 'Error:' }}</span>
        <pre class="result" [class.error]="!r.ok"><code>{{ r.output || '(no imprime nada)' }}</code></pre>
      </div>
    } @else if (expected()) {
      <div>
        <span class="label">Debería salir:</span>
        <pre class="result"><code>{{ expected() }}</code></pre>
      </div>
    }
  `,
})
export class RunnableCode {
  readonly code = input.required<string>();
  /** Lo que sale con el código original; se ve hasta que se ejecuta. */
  readonly expected = input<string>();
  private readonly runner = inject(PythonRunner);

  protected readonly draft = linkedSignal(() => this.code());
  protected readonly running = signal(false);
  /** El código ya corre; antes se está arrancando Python o bajando paquetes. */
  protected readonly started = signal(false);
  protected readonly result = signal<RunResult | null>(null);

  protected async run(): Promise<void> {
    this.running.set(true);
    this.started.set(false);
    try {
      this.result.set(await this.runner.run(this.draft(), () => this.started.set(true)));
    } finally {
      this.running.set(false);
    }
  }
}
