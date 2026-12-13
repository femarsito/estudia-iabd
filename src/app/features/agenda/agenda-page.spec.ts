import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { signal } from '@angular/core';
import { AgendaPage } from './agenda-page';
import { Agenda, AgendaService } from '../../core/agenda';
import { ProgressService } from '../../core/progress.service';
import { StudyStore } from '../../core/study.store';
import { Progress } from '../../core/models';
import { emptyProgress } from '../../core/progress-codec';

const agenda: Agenda = {
  checked: '2026-12-13',
  deadlines: [{ id: 'pia-t3', module: 'pia', title: 'Tarea 3', due: '2026-12-16T23:55' }],
  exams: { summary: '', facts: [], modules: [] },
  notes: [],
  plan: {
    note: '',
    days: [
      { date: '2026-12-13', items: [{ t: 'Ayer', min: 10 }] },
      { date: '2026-12-14', items: [{ t: 'Lee PIA UD3', min: 30, go: '/unidad/pia-ud03' }, { t: 'Tarea', min: 20 }] },
    ],
  },
};

function setup() {
  const progress = signal<Progress>(emptyProgress());
  const fakeProgress = {
    progress,
    setPlanMark: (key: string, done: boolean) => progress.update((p) => ({ ...p, plan: { ...p.plan, [key]: { done, at: Date.now() } } })),
  };
  TestBed.configureTestingModule({
    providers: [
      provideRouter([]),
      { provide: AgendaService, useValue: { agenda: signal(agenda), load: () => Promise.resolve() } },
      { provide: ProgressService, useValue: fakeProgress },
      { provide: StudyStore, useValue: { today: signal('2026-12-14'), reviewIds: signal(['q1', 'q2']) } },
    ],
  });
  const fixture = TestBed.createComponent(AgendaPage);
  fixture.detectChanges();
  const el = fixture.nativeElement as HTMLElement;
  return { fixture, el, progress };
}

describe('AgendaPage', () => {
  it('enseña lo de hoy con minutos, enlace y el repaso con su número', () => {
    const { el } = setup();
    const today = el.querySelector('[aria-labelledby="today-title"]')!;
    expect(today.textContent).toContain('Lee PIA UD3');
    expect(today.textContent).toContain('30 min');
    expect(today.querySelector('a.go')!.getAttribute('href')).toBe('/unidad/pia-ud03');
    expect(today.querySelector('a.review')!.textContent).toContain('2 preguntas');
  });

  it('marca y desmarca una casilla', () => {
    const { fixture, el, progress } = setup();
    const box = () => el.querySelector<HTMLButtonElement>('[aria-labelledby="today-title"] app-plan-item button')!;
    box().click();
    fixture.detectChanges();
    expect(progress().plan?.['plan:2026-12-14:Lee PIA UD3']?.done).toBe(true);
    expect(box().getAttribute('aria-pressed')).toBe('true');
    box().click();
    fixture.detectChanges();
    expect(progress().plan?.['plan:2026-12-14:Lee PIA UD3']?.done).toBe(false);
    expect(box().getAttribute('aria-pressed')).toBe('false');
  });

  it('avisa de lo que quedó sin hacer de días anteriores', () => {
    const { el } = setup();
    expect(el.querySelector('.late')!.textContent).toContain('Ayer');
  });
});
