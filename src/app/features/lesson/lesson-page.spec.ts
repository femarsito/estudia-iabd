import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { StudyStore } from '../../core/study.store';
import { PythonRunner } from '../../core/python-runner';
import { Unit } from '../../core/models';
import { LessonPage } from './lesson-page';

const unit: Unit = {
  id: 'saa-ud01',
  moduleId: 'saa',
  number: 1,
  title: 'Unidad',
  lessons: [{ id: 'saa-ud01-l01', kind: 'read', title: 'Lee', section: '1', cards: [{ body: 'uno' }, { body: 'dos' }, { body: 'tres' }] }],
  questions: [],
};

function open(t?: string, u: Unit = unit) {
  TestBed.resetTestingModule();
  TestBed.configureTestingModule({ providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()] });
  const store = TestBed.inject(StudyStore);
  store.index.set({ modules: [] });
  store.units.set(new Map([[u.id, u]]));
  const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
  const fixture = TestBed.createComponent(LessonPage);
  fixture.componentRef.setInput('lessonId', 'saa-ud01-l01');
  if (t !== undefined) fixture.componentRef.setInput('t', t);
  fixture.detectChanges();
  const el = fixture.nativeElement as HTMLElement;
  const swipe = (dx: number, dy = 0) => {
    const card = el.querySelector('article')!;
    card.dispatchEvent(new PointerEvent('pointerdown', { clientX: 200, clientY: 300, pointerType: 'touch' }));
    card.dispatchEvent(new PointerEvent('pointerup', { clientX: 200 + dx, clientY: 300 + dy, pointerType: 'touch' }));
  };
  return { el, navigate, swipe, fixture };
}

const lastT = (navigate: ReturnType<typeof open>['navigate']) => navigate.mock.calls.at(-1)?.[1]?.queryParams?.['t'];

describe('LessonPage, tarjetas', () => {
  beforeEach(() => localStorage.clear());

  it('al entrar sin ?t= retoma la última tarjeta guardada, sin dejar entrada en el historial', () => {
    localStorage.setItem('estudia-iabd:tarjeta:saa-ud01-l01', '2');
    const { navigate } = open();
    expect(navigate).toHaveBeenCalledWith([], { queryParams: { t: 2 }, replaceUrl: true });
  });

  it('enseña la tarjeta de la dirección y la guarda', () => {
    const { el } = open('1');
    expect(el.textContent).toContain('dos');
    expect(localStorage.getItem('estudia-iabd:tarjeta:saa-ud01-l01')).toBe('1');
  });

  it('una ?t= fuera de rango se queda en la última tarjeta', () => {
    expect(open('99').el.textContent).toContain('tres');
  });

  it('deslizar a la izquierda pasa y a la derecha vuelve; un gesto vertical no hace nada', () => {
    const { navigate, swipe } = open('1');
    swipe(-120);
    expect(lastT(navigate)).toBe(2);
    swipe(120);
    expect(lastT(navigate)).toBe(0);
    navigate.mockClear();
    swipe(-80, 200);
    expect(navigate).not.toHaveBeenCalled();
  });

  it('las flechas del teclado pasan de tarjeta y no salen de los límites', () => {
    const { navigate } = open('0');
    navigate.mockClear();
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft' }));
    expect(navigate).not.toHaveBeenCalled();
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight' }));
    expect(lastT(navigate)).toBe(1);
  });
});

describe('LessonPage, explicaciones', () => {
  const withExplain: Unit = {
    ...unit,
    lessons: [{ id: 'saa-ud01-l01', kind: 'read', title: 'Lee', section: '1', cards: [{ body: 'Usa `append(x)`.' }, { body: 'dos' }] }],
    explain: [{ term: 'append(x)', what: 'Añade x al final.', steps: [{ say: 'Después', boxes: ['a', 'x'], mark: [1] }] }],
  };
  beforeEach(() => localStorage.clear());

  it('al tocar un término se abre la hoja con su explicación', () => {
    const { el } = open('0', withExplain);
    (el.querySelector('button.explain') as HTMLButtonElement).click();
    TestBed.tick();
    const sheet = el.querySelector('dialog')!;
    expect(sheet.textContent).toContain('Añade x al final.');
    expect(sheet.querySelectorAll('.box').length).toBe(2);
    expect(sheet.querySelector('.box.mark')?.textContent).toContain('x');
  });

  it('con la hoja abierta la flecha derecha no pasa de tarjeta', () => {
    const { el, navigate } = open('0', withExplain);
    (el.querySelector('button.explain') as HTMLButtonElement).click();
    TestBed.tick();
    navigate.mockClear();
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight' }));
    expect(navigate).not.toHaveBeenCalled();
  });

  it('sin explain en la unidad no hay botones', () => {
    expect(open('0').el.querySelector('button.explain')).toBeNull();
  });
});

describe('LessonPage, tarjetas que enseñan', () => {
  const q1 = { id: 'saa-ud01-q001', type: 'truefalse' as const, prompt: '¿Sale 3?', answer: true, explanation: 'Porque 1 + 2 es 3.', source: 'SAA UD1', difficulty: 1 as const };
  const teaching: Unit = {
    ...unit,
    lessons: [{ id: 'saa-ud01-l01', kind: 'read', title: 'Lee', section: '1', cards: [
      { body: 'Suma.', code: 'print(1 + 2)', output: '3', check: q1.id },
      { body: 'dos' },
    ] }],
    questions: [q1],
  };
  beforeEach(() => localStorage.clear());

  it('una tarjeta con código enseña el código y lo que sale', () => {
    const { el } = open('0', teaching);
    expect(el.querySelector('.card-code pre')?.textContent).toContain('print(1 + 2)');
    expect(el.querySelector('.card-code .out')?.textContent).toContain('3');
  });

  it('la pregunta intercalada se responde, se guarda y enseña la explicación', () => {
    const { el } = open('0', teaching);
    const record = vi.spyOn(TestBed.inject(StudyStore).progress, 'recordAnswer');
    const opts = el.querySelectorAll<HTMLButtonElement>('app-card-check .opt');
    opts[0].click();
    TestBed.tick();
    (el.querySelector('app-card-check [data-action="check"]') as HTMLButtonElement).click();
    TestBed.tick();
    expect(record).toHaveBeenCalledWith(q1.id, true, expect.any(Number));
    expect(el.querySelector('app-card-check')?.textContent).toContain('Porque 1 + 2 es 3.');
  });
  it('al pasar a otra tarjeta con código no se queda lo que salió en la anterior', async () => {
    const two: Unit = { ...unit, lessons: [{ id: 'saa-ud01-l01', kind: 'read', title: 'Lee', section: '1', cards: [
      { body: 'uno', code: 'print(1)', output: '1', run: true },
      { body: 'dos', code: 'print(2)', output: '2', run: true },
    ] }] };
    const { el, fixture } = open('0', two);
    vi.spyOn(TestBed.inject(PythonRunner), 'run').mockResolvedValue({ ok: true, output: 'uno ejecutado' });
    (el.querySelector('app-runnable-code [data-action="run"]') as HTMLButtonElement).click();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(el.textContent).toContain('uno ejecutado');
    fixture.componentRef.setInput('t', '1');
    fixture.detectChanges();
    expect(el.textContent).not.toContain('uno ejecutado');
    expect(el.querySelector('app-runnable-code')?.textContent).toContain('Debería salir');
  });

  it('la pregunta intercalada solo cuenta la primera respuesta aunque vuelvas a la tarjeta', () => {
    const { el, fixture } = open('0', teaching);
    const record = vi.spyOn(TestBed.inject(StudyStore).progress, 'recordAnswer');
    const answer = () => {
      el.querySelectorAll<HTMLButtonElement>('app-card-check .opt')[1].click();
      TestBed.tick();
      (el.querySelector('app-card-check [data-action="check"]') as HTMLButtonElement).click();
      TestBed.tick();
    };
    answer();
    fixture.componentRef.setInput('t', '1');
    fixture.detectChanges();
    fixture.componentRef.setInput('t', '0');
    fixture.detectChanges();
    answer();
    expect(record).toHaveBeenCalledTimes(1);
  });
});
