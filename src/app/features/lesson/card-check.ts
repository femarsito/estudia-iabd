import { ChangeDetectionStrategy, Component, inject, input, signal } from '@angular/core';
import { ChoiceQ, FillQ, MatchQ, OrderQ, Question, TrueFalseQ } from '../../core/models';
import { StudyStore } from '../../core/study.store';
import { Icon } from '../../shared/icon';
import { RichTextPipe } from '../../shared/rich-text';
import { Answer } from '../quiz/questions/answer';
import { ChoiceQuestion } from '../quiz/questions/choice-question';
import { FillQuestion } from '../quiz/questions/fill-question';
import { MatchQuestion } from '../quiz/questions/match-question';
import { OrderQuestion } from '../quiz/questions/order-question';

/** Pregunta corta dentro de la lección, justo después de la tarjeta: comprueba que se ha entendido y cuenta para el repaso. */
@Component({
  selector: 'app-card-check',
  imports: [Icon, RichTextPipe, ChoiceQuestion, FillQuestion, MatchQuestion, OrderQuestion],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    :host { display: grid; gap: var(--s3); padding-top: var(--s4); border-top: 2px dashed var(--rule); }
    .lead { margin: 0; font-weight: 800; font-stretch: 88%; font-size: 15px; color: var(--ink-soft); }
    .slip { padding: var(--s3) var(--s4); border-radius: var(--radius); display: grid; gap: var(--s1); }
    .slip.ok { background: var(--ok-wash); box-shadow: inset 0 0 0 2px var(--ok); }
    .slip.ko { background: var(--ko-wash); box-shadow: inset 0 0 0 2px var(--ko); }
    .slip strong { display: flex; gap: 6px; align-items: center; font-size: 18px; }
    .slip.ok strong app-icon { color: var(--ok); }
    .slip.ko strong app-icon { color: var(--ko); }
  `,
  template: `
    <p class="lead">¿Lo has pillado?</p>
    @switch (question().type) {
      @case ('match') { <app-match-question [question]="asMatch()" (answered)="onAnswer($event)" /> }
      @case ('fill') { <app-fill-question [question]="asFill()" (answered)="onAnswer($event)" /> }
      @case ('order') { <app-order-question [question]="asOrder()" (answered)="onAnswer($event)" /> }
      @default { <app-choice-question [question]="asChoice()" (answered)="onAnswer($event)" /> }
    }
    @if (last(); as a) {
      <div class="slip" [class.ok]="a.ok" [class.ko]="!a.ok" role="status">
        <strong><app-icon [name]="a.ok ? 'check' : 'cross'" /> {{ a.ok ? 'Bien' : 'No es esa' }}</strong>
        <div class="rich" [innerHTML]="question().explanation | richText"></div>
      </div>
    }
  `,
})
export class CardCheck {
  readonly question = input.required<Question>();
  /** Preguntas ya contestadas en esta lección: volver a la tarjeta y acertar a la segunda no cuenta para el repaso. */
  readonly answered = input<Set<string>>(new Set());
  private readonly store = inject(StudyStore);
  protected readonly last = signal<Answer | null>(null);

  protected asChoice = () => this.question() as ChoiceQ | TrueFalseQ;
  protected asMatch = () => this.question() as MatchQ;
  protected asOrder = () => this.question() as OrderQ;
  protected asFill = () => this.question() as FillQ;

  protected onAnswer(a: Answer): void {
    const id = this.question().id;
    if (!this.answered().has(id)) this.store.progress.recordAnswer(id, a.ok, a.ms);
    this.answered().add(id);
    this.last.set(a);
  }
}
