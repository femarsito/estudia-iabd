import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { App } from './app';
import { REMOTE_STORE, RemoteStore } from './core/sync/remote-store';

describe('App', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [App],
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    }).compileComponents();
  });

  it('tiene la navegación principal con sus cinco secciones', async () => {
    const fixture = TestBed.createComponent(App);
    await fixture.whenStable();
    const links = [...(fixture.nativeElement as HTMLElement).querySelectorAll('nav a')].map((a) => a.textContent?.trim());
    expect(links).toEqual(['Inicio', 'Módulos', 'Agenda', 'Progreso', 'Ajustes']);
  });

  it('pinta el separador del módulo activo en la raíz del documento', async () => {
    const fixture = TestBed.createComponent(App);
    await fixture.whenStable();
    expect(document.documentElement.dataset['board']).toBe('saa');
  });
});

describe('App y la sincronización', () => {
  const remote: RemoteStore = {
    uid: () => 'A',
    email: () => 'a@ejemplo.es',
    signIn: async () => 'A',
    signOut: async () => undefined,
    readAll: async () => ({ answersByDay: {}, state: null }),
    writeDays: async () => undefined,
    writeState: async () => undefined,
  };

  function start() {
    TestBed.resetTestingModule();
    const factory = vi.fn(() => Promise.resolve(remote));
    TestBed.configureTestingModule({
      imports: [App],
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting(), { provide: REMOTE_STORE, useValue: factory }],
    });
    TestBed.createComponent(App);
    return factory;
  }

  beforeEach(() => localStorage.clear());

  it('sin sesión iniciada no carga nada de la sincronización', async () => {
    const factory = start();
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(factory).not.toHaveBeenCalled();
  });

  it('con una sesión de otras veces sincroniza al abrir', async () => {
    localStorage.setItem('estudia-iabd:sync', JSON.stringify({ uid: 'A', active: true, marks: { dayCounts: {}, stateJson: null }, at: null }));
    const factory = start();
    await vi.waitFor(() => expect(factory).toHaveBeenCalled());
  });
});
