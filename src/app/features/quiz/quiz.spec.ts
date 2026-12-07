import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { StudyStore } from '../../core/study.store';
import { Quiz } from './quiz';

function open(mode: string, id = 'todo') {
  localStorage.clear();
  TestBed.resetTestingModule();
  TestBed.configureTestingModule({ providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()] });
  const store = TestBed.inject(StudyStore);
  store.index.set({ modules: [] });
  const fixture = TestBed.createComponent(Quiz);
  fixture.componentRef.setInput('mode', mode);
  fixture.componentRef.setInput('id', id);
  fixture.detectChanges();
  return fixture.nativeElement as HTMLElement;
}

describe('Quiz sin preguntas', () => {
  it('«mis fallos» sin fallos lo dice y no se cuelga', () => {
    expect(open('misses').textContent).toContain('nada que repasar');
  });

  it('el repaso de hoy vacío también lo dice', () => {
    expect(open('review', 'hoy').textContent).toContain('nada que repasar');
  });

  it('un modo que no existe no rompe la pantalla', () => {
    expect(open('inventado', 'x').textContent).toContain('No hay preguntas');
  });
});
