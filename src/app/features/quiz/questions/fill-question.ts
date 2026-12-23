import { ChangeDetectionStrategy, Component, computed, input, output, signal } from '@angular/core';
import { FillQ } from '../../../core/models';
import { RichTextPipe } from '../../../shared/rich-text';
import { Icon } from '../../../shared/icon';
import { QUESTION_STYLES } from './question-styles';
import { Answer, startTimer } from './answer';

/** Sin espacios, sin tildes y con un solo tipo de comilla: `df[ "a" ]` vale lo mismo que `df['a']`, «debil» lo mismo que «débil». */
export function normalizeCode(s: string): string {
  return s.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/\s+/g, '').replace(/["`]/g, "'");
}

/** Completa el código: se escribe lo que falta en el hueco. */
@Component({
  selector: 'app-fill-question',
  imports: [RichTextPipe, Icon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: [
    QUESTION_STYLES,
    `
    pre { white-space: pre-wrap; word-break: break-word; }
    input {
      font: inherit; font-size: 16px; color: #fff; background: #2a2f3a; border: 0; border-bottom: 2px solid #8fb4ff;
      border-radius: 4px 4px 0 0; padding: 0 6px; min-width: 6ch; field-sizing: content;
    }
    input:focus-visible { background: #343b4a; border-bottom-color: #fff; outline: 2px solid #8fb4ff; outline-offset: 2px; }
    input.ok { border-bottom-color: #5fd38a; background: #1f3a2a; }
    input.ko { border-bottom-color: #ff8a80; background: #43262a; text-decoration: line-through; }
    .sol { display: flex; gap: var(--s2); align-items: center; font-size: 16px; }
    .sol code { font-weight: 700; }
    .sol app-icon { color: var(--ok); --icon-size: 20px; }
    `,
  ],
  template: `
    <div class="prompt rich" [innerHTML]="question().prompt | richText"></div>
    <pre translate="no"><code>{{ parts()[0] }}<input #box type="text" name="hueco" aria-label="Lo que falta en el hueco" autocomplete="off" autocapitalize="off"
      autocorrect="off" spellcheck="false" enterkeyhint="done" [value]="text()" [disabled]="checked()"
      [class.ok]="showMarks() && ok()" [class.ko]="showMarks() && !ok()"
      (input)="text.set(box.value)" (keydown.enter)="text().trim() && !checked() && check()" />{{ parts()[1] }}</code></pre>
    @if (showMarks() && !ok()) {
      <p class="sol"><app-icon name="check" /> Era: <code>{{ question().answer[0] }}</code></p>
    }
    @if (!checked()) {
      <button type="button" class="btn btn--block check" data-action="check" [disabled]="!text().trim()" (click)="check()">Comprobar</button>
    }
  `,
})
export class FillQuestion {
  readonly question = input.required<FillQ>();
  readonly reveal = input(true);
  readonly answered = output<Answer>();

  protected readonly text = signal('');
  protected readonly checked = signal(false);
  private readonly elapsed = startTimer();

  protected readonly parts = computed(() => {
    const [before, after = ''] = this.question().code.split('___');
    return [before, after];
  });
  protected readonly ok = computed(() => {
    const given = normalizeCode(this.text());
    return this.question().answer.some((a) => normalizeCode(a) === given);
  });
  protected readonly showMarks = computed(() => this.checked() && this.reveal());

  protected check(): void {
    this.checked.set(true);
    this.answered.emit({ ok: this.ok(), ms: this.elapsed() });
  }
}
