import { TestBed } from '@angular/core/testing';
import { ProgressService, STORAGE_KEY } from './progress.service';
import { serializeProgress } from './progress-codec';

describe('ProgressService', () => {
  beforeEach(() => {
    localStorage.clear();
    TestBed.resetTestingModule();
  });

  afterEach(() => vi.restoreAllMocks());

  const create = () => TestBed.inject(ProgressService);

  it('con datos rotos arranca vacío, avisa y guarda una copia de lo roto', () => {
    localStorage.setItem(STORAGE_KEY, '{roto');
    const svc = create();
    expect(svc.progress().answers).toEqual([]);
    expect(svc.loadError()).not.toBeNull();
    const backupKey = Object.keys(localStorage).find((k) => k.startsWith(`${STORAGE_KEY}:roto:`));
    expect(backupKey && localStorage.getItem(backupKey)).toBe('{roto');
  });

  it('con datos rotos y sin espacio para la copia, arranca igualmente', () => {
    localStorage.setItem(STORAGE_KEY, '{roto');
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('lleno', 'QuotaExceededError');
    });
    const svc = create();
    expect(svc.progress().answers).toEqual([]);
    expect(svc.loadError()).not.toBeNull();
  });

  it('tras copiar el dato roto no lo vuelve a copiar en el siguiente arranque', () => {
    localStorage.setItem(STORAGE_KEY, '{roto');
    create();
    TestBed.resetTestingModule();
    create();
    expect(Object.keys(localStorage).filter((k) => k.includes(':roto:')).length).toBe(1);
  });

  it('si no pudo copiar el dato roto, no lo sobrescribe al guardar', () => {
    localStorage.setItem(STORAGE_KEY, '{roto');
    const spy = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('lleno', 'QuotaExceededError');
    });
    const svc = create();
    spy.mockRestore();
    svc.recordAnswer('a', true, 1000);
    expect(localStorage.getItem(STORAGE_KEY)).toBe('{roto');
  });

  it('si el navegador bloquea el almacenamiento, arranca igualmente y avisa', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new DOMException('bloqueado', 'SecurityError');
    });
    const svc = create();
    expect(svc.progress().answers).toEqual([]);
    expect(svc.loadError()).not.toBeNull();
  });

  it('un guardado correcto quita el aviso de falta de espacio', () => {
    const svc = create();
    const spy = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('lleno', 'QuotaExceededError');
    });
    svc.recordAnswer('a', true, 1000);
    spy.mockRestore();
    svc.recordAnswer('b', true, 1000);
    expect(svc.loadError()).toBeNull();
  });

  it('recordAnswer guarda en localStorage', () => {
    create().recordAnswer('saa-ud01-q001', true, 4000);
    expect(localStorage.getItem(STORAGE_KEY)).toContain('saa-ud01-q001');
  });

  it('importar algo que no es un progreso no cambia nada', () => {
    const svc = create();
    svc.recordAnswer('a', true, 1000);
    expect(svc.importText('hola')).toBe('invalid');
    expect(svc.progress().answers.length).toBe(1);
  });

  it('importar el propio export no duplica nada', () => {
    const svc = create();
    svc.recordAnswer('a', true, 1000);
    svc.completeLesson('saa-ud01-l01');
    expect(svc.importText(serializeProgress(svc.progress()))).toBe('ok');
    expect(svc.progress().answers.length).toBe(1);
  });

  it('si otra pestaña guardó respuestas, guardar las propias no las pierde', () => {
    const svc = create();
    svc.recordAnswer('a', true, 1000);
    const stored = JSON.parse(localStorage.getItem(STORAGE_KEY)!);
    stored.answers.push({ q: 'de-la-otra-pestaña', ok: true, at: 5, ms: 800 });
    localStorage.setItem(STORAGE_KEY, JSON.stringify(stored));

    svc.recordAnswer('b', true, 1000);
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY)!).answers.map((x: { q: string }) => x.q).sort();
    expect(saved).toEqual(['a', 'b', 'de-la-otra-pestaña']);
    expect(svc.progress().answers.length).toBe(3);
  });

  it('lo que guarda otra pestaña aparece al momento sin recargar', () => {
    const svc = create();
    svc.recordAnswer('a', true, 1000);
    const stored = JSON.parse(localStorage.getItem(STORAGE_KEY)!);
    stored.answers.push({ q: 'de-la-otra-pestaña', ok: false, at: 7, ms: 600 });
    window.dispatchEvent(new StorageEvent('storage', { key: STORAGE_KEY, newValue: JSON.stringify(stored) }));
    expect(svc.progress().answers.map((x) => x.q)).toContain('de-la-otra-pestaña');
  });

  it('un cambio de otra clave del almacenamiento no toca el progreso', () => {
    const svc = create();
    window.dispatchEvent(new StorageEvent('storage', { key: 'otra-cosa', newValue: '{}' }));
    expect(svc.progress().answers).toEqual([]);
  });

  it('cambiar un ajuste anota cuándo se cambió', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 11, 7, 10));
    const svc = create();
    expect(svc.progress().settingsAt).toBeUndefined();
    svc.updateSettings({ theme: 'dark' });
    expect(svc.progress().settingsAt).toBe(new Date(2026, 11, 7, 10).getTime());
    vi.useRealTimers();
  });

  it('mergeIn suma lo de otro dispositivo sin perder lo local', () => {
    const svc = create();
    svc.recordAnswer('local', true, 1000);
    const other = { ...svc.progress(), answers: [{ q: 'remota', ok: false, at: 5, ms: 900 }], lessonsDone: { 'saa-ud01-l02': 7 } };
    svc.mergeIn(other);
    expect(svc.progress().answers.map((a) => a.q).sort()).toEqual(['local', 'remota']);
    expect(svc.progress().lessonsDone['saa-ud01-l02']).toBe(7);
    expect(localStorage.getItem(STORAGE_KEY)).toContain('remota');
  });

  it('si no queda espacio avisa y sigue funcionando en memoria', () => {
    const svc = create();
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('lleno', 'QuotaExceededError');
    });
    svc.recordAnswer('a', true, 1000);
    expect(svc.progress().answers.length).toBe(1);
    expect(svc.loadError()).toContain('espacio');
  });
});
