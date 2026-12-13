import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { signal } from '@angular/core';
import { SyncService, SyncStatus } from '../../core/sync/sync.service';
import { Settings } from './settings';

/** Un SyncService de mentira para ver qué enseña y qué pide el bloque de Ajustes. */
function setup(status: SyncStatus = 'off', available = true) {
  const fake = {
    available,
    status: signal<SyncStatus>(status),
    account: signal<string | null>(status === 'off' ? null : 'a@ejemplo.es'),
    lastSyncAt: signal<number | null>(null),
    message: signal<string | null>(null),
    signIn: vi.fn((): Promise<'ok' | 'other-account' | 'error'> => Promise.resolve('ok')),
    signOut: vi.fn(() => Promise.resolve()),
    syncNow: vi.fn(() => Promise.resolve()),
    prepare: vi.fn(),
  };
  TestBed.resetTestingModule();
  TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting(), { provide: SyncService, useValue: fake }] });
  const fixture = TestBed.createComponent(Settings);
  fixture.detectChanges();
  const el = fixture.nativeElement as HTMLElement;
  const button = (text: string) => [...el.querySelectorAll('button')].find((b) => b.textContent?.includes(text)) as HTMLButtonElement | undefined;
  const flush = async () => {
    await fixture.whenStable();
    fixture.detectChanges();
  };
  return { fake, el, button, flush };
}

describe('Settings: sincronizar entre dispositivos', () => {
  it('sin sesión ofrece sincronizar con Google', () => {
    const { button, el } = setup('off');
    expect(button('Sincronizar con Google')).toBeDefined();
    expect(el.textContent).toContain('opcional');
  });

  it('si Firebase no está configurado no enseña nada de sincronizar', () => {
    const { el } = setup('off', false);
    expect(el.textContent).not.toContain('Sincronizar');
    expect(el.textContent).toContain('Exportar progreso');
  });

  it('al pulsar pide iniciar sesión', async () => {
    const { fake, button } = setup('off');
    button('Sincronizar con Google')!.click();
    expect(fake.signIn).toHaveBeenCalledWith(false);
  });

  it('si la cuenta es otra, pregunta antes de unir el progreso del dispositivo', async () => {
    const { fake, button, flush, el } = setup('off');
    fake.signIn.mockResolvedValueOnce('other-account');
    button('Sincronizar con Google')!.click();
    await flush();
    expect(el.textContent).toContain('otra cuenta');
    fake.signIn.mockResolvedValueOnce('ok');
    button('Unir el progreso')!.click();
    expect(fake.signIn).toHaveBeenLastCalledWith(true);
  });

  it('cancelar la unión vuelve al botón normal sin iniciar sesión', async () => {
    const { fake, button, flush } = setup('off');
    fake.signIn.mockResolvedValueOnce('other-account');
    button('Sincronizar con Google')!.click();
    await flush();
    button('Cancelar')!.click();
    await flush();
    expect(button('Sincronizar con Google')).toBeDefined();
    expect(fake.signIn).toHaveBeenCalledTimes(1);
  });

  it('con sesión enseña la cuenta y permite sincronizar ahora y cerrar sesión', () => {
    const { fake, button, el } = setup('idle');
    expect(el.textContent).toContain('a@ejemplo.es');
    button('Sincronizar ahora')!.click();
    expect(fake.syncNow).toHaveBeenCalled();
    button('Cerrar sesión')!.click();
    expect(fake.signOut).toHaveBeenCalled();
  });

  it('enseña el mensaje del servicio, por ejemplo sin conexión', async () => {
    const { fake, flush, el } = setup('offline');
    fake.message.set('Sin conexión: lo que hagas se subirá al volver.');
    await flush();
    expect(el.textContent).toContain('Sin conexión');
  });
});
