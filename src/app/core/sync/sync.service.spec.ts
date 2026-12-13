import { TestBed } from '@angular/core/testing';
import { AnswerRecord } from '../models';
import { localDay } from '../dates';
import { ProgressService } from '../progress.service';
import { REMOTE_STORE, RemoteNotConfiguredError, RemoteOfflineError, RemoteStore } from './remote-store';
import { RemoteSnapshot, RemoteState, answerKey } from './sync-codec';
import { SyncService } from './sync.service';

/** El «servidor»: lo comparten todos los dispositivos de la prueba. */
class FakeCloud {
  days: Record<string, Record<string, AnswerRecord>> = {};
  state: RemoteState | null = null;
  offline = false;
  writes = 0;
}

class FakeRemote implements RemoteStore {
  constructor(
    private readonly cloud: FakeCloud,
    private readonly user: { uid: string; email: string },
  ) {}
  uid = () => this.user.uid;
  email = () => this.user.email;
  signIn = async () => this.user.uid;
  signOut = async () => undefined;
  async readAll(): Promise<RemoteSnapshot> {
    this.check();
    return structuredClone({ answersByDay: this.cloud.days, state: this.cloud.state });
  }
  async writeDays(days: Record<string, Record<string, AnswerRecord>>): Promise<void> {
    this.check();
    this.cloud.writes++;
    for (const [day, answers] of Object.entries(days)) this.cloud.days[day] = { ...this.cloud.days[day], ...structuredClone(answers) };
  }
  async writeState(state: RemoteState): Promise<void> {
    this.check();
    this.cloud.writes++;
    this.cloud.state = structuredClone(state);
  }
  private check(): void {
    if (this.cloud.offline) throw new RemoteOfflineError();
  }
}

const USER_A = { uid: 'A', email: 'a@ejemplo.es' };
const USER_B = { uid: 'B', email: 'b@ejemplo.es' };
const today = () => localDay(Date.now());
const cloudQuestions = (cloud: FakeCloud) => Object.values(cloud.days).flatMap((d) => Object.values(d).map((a) => a.q)).sort();
const remoteAnswer = (q: string, at: number): AnswerRecord => ({ q, ok: true, at, ms: 800 });

/** Un dispositivo: módulo de pruebas nuevo, con su remoto falso. El localStorage es el de «este dispositivo». */
function device(cloud: FakeCloud, user = USER_A) {
  TestBed.resetTestingModule();
  const factory = vi.fn(() => Promise.resolve(new FakeRemote(cloud, user) as RemoteStore));
  TestBed.configureTestingModule({ providers: [{ provide: REMOTE_STORE, useValue: factory }] });
  return { sync: TestBed.inject(SyncService), progress: TestBed.inject(ProgressService), factory };
}

describe('SyncService', () => {
  beforeEach(() => localStorage.clear());
  afterEach(() => vi.useRealTimers());

  it('sin sesión no hace nada ni carga el remoto', async () => {
    const { sync, progress, factory } = device(new FakeCloud());
    progress.recordAnswer('a', true, 1000);
    sync.start();
    await sync.syncNow();
    expect(sync.status()).toBe('off');
    expect(factory).not.toHaveBeenCalled();
  });

  it('al iniciar sesión con datos distintos en los dos lados, quedan todos en los dos', async () => {
    const cloud = new FakeCloud();
    const at = new Date(2026, 11, 1, 10).getTime();
    cloud.days['2026-12-01'] = { [answerKey(remoteAnswer('remota', at))]: remoteAnswer('remota', at) };
    const { sync, progress } = device(cloud);
    progress.recordAnswer('local', true, 1000);
    expect(await sync.signIn()).toBe('ok');
    expect(progress.progress().answers.map((a) => a.q).sort()).toEqual(['local', 'remota']);
    expect(cloudQuestions(cloud)).toEqual(['local', 'remota']);
    expect(sync.status()).toBe('idle');
    expect(sync.account()).toBe('a@ejemplo.es');
  });

  it('con el local vacío recibe lo del remoto, y con el remoto vacío le da lo local', async () => {
    const full = new FakeCloud();
    const first = device(full);
    first.progress.recordAnswer('a', true, 1000);
    first.progress.completeLesson('saa-ud01-l01');
    await first.sync.signIn();
    expect(full.state?.lessonsDone['saa-ud01-l01']).toBeGreaterThan(0);

    localStorage.clear();
    const second = device(full);
    await second.sync.signIn();
    expect(second.progress.progress().answers.map((a) => a.q)).toEqual(['a']);
    expect(second.progress.progress().lessonsDone['saa-ud01-l01']).toBeGreaterThan(0);
  });

  it('sin conexión no pierde nada y lo pendiente se sube al volver', async () => {
    const cloud = new FakeCloud();
    const { sync, progress } = device(cloud);
    await sync.signIn();
    cloud.offline = true;
    progress.recordAnswer('sin-red', true, 1000);
    await sync.syncNow();
    expect(sync.status()).toBe('offline');
    expect(progress.progress().answers.map((a) => a.q)).toContain('sin-red');
    expect(cloudQuestions(cloud)).not.toContain('sin-red');

    cloud.offline = false;
    await sync.syncNow();
    expect(sync.status()).toBe('idle');
    expect(cloudQuestions(cloud)).toContain('sin-red');
  });

  it('dos dispositivos con respuestas el mismo día acaban con las dos en el documento del día', async () => {
    const cloud = new FakeCloud();
    const phone = device(cloud);
    phone.progress.recordAnswer('del-movil', true, 1000);
    await phone.sync.signIn();

    localStorage.clear();
    const pc = device(cloud);
    pc.progress.recordAnswer('del-pc', true, 1000);
    await pc.sync.signIn();

    expect(Object.keys(cloud.days)).toEqual([today()]);
    expect(cloudQuestions(cloud)).toEqual(['del-movil', 'del-pc']);
    expect(pc.progress.progress().answers.map((a) => a.q).sort()).toEqual(['del-movil', 'del-pc']);
  });

  it('tras un cambio local sube lo nuevo a los 3 segundos', async () => {
    vi.useFakeTimers();
    const cloud = new FakeCloud();
    const { sync, progress } = device(cloud);
    await sync.signIn();
    progress.recordAnswer('nueva', true, 1000);
    TestBed.tick();
    await vi.advanceTimersByTimeAsync(3000);
    expect(cloudQuestions(cloud)).toContain('nueva');
  });

  it('cerrar sesión deja lo local intacto y deja de sincronizar', async () => {
    const cloud = new FakeCloud();
    const { sync, progress } = device(cloud);
    progress.recordAnswer('a', true, 1000);
    await sync.signIn();
    await sync.signOut();
    expect(sync.status()).toBe('off');
    expect(sync.account()).toBeNull();

    progress.recordAnswer('b', true, 1000);
    const writes = cloud.writes;
    await sync.syncNow();
    expect(cloud.writes).toBe(writes);
    expect(progress.progress().answers.map((x) => x.q)).toEqual(['a', 'b']);
  });

  it('con otra cuenta de Google pregunta antes de unir el progreso de la anterior', async () => {
    const cloudA = new FakeCloud();
    const a = device(cloudA, USER_A);
    a.progress.recordAnswer('de-a', true, 1000);
    await a.sync.signIn();
    await a.sync.signOut();

    const cloudB = new FakeCloud();
    const b = device(cloudB, USER_B);
    expect(await b.sync.signIn()).toBe('other-account');
    expect(cloudB.writes).toBe(0);
    expect(b.sync.status()).toBe('off');

    expect(await b.sync.signIn(true)).toBe('ok');
    expect(cloudQuestions(cloudB)).toEqual(['de-a']);
  });

  it('si Firebase aún no está configurado lo dice, sin tratarlo como un fallo', async () => {
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({ providers: [{ provide: REMOTE_STORE, useValue: () => Promise.reject(new RemoteNotConfiguredError()) }] });
    const sync = TestBed.inject(SyncService);
    expect(await sync.signIn()).toBe('error');
    expect(sync.message()).toContain('configurada');
    expect(sync.status()).toBe('off');
  });

  it('si el navegador bloquea la ventana de Google lo explica', async () => {
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({ providers: [{ provide: REMOTE_STORE, useValue: () => Promise.reject(Object.assign(new Error('x'), { code: 'auth/popup-blocked' })) }] });
    const sync = TestBed.inject(SyncService);
    expect(await sync.signIn()).toBe('error');
    expect(sync.message()).toContain('bloqueado la ventana');
  });

  it('si falla el inicio de sesión avisa y no queda activa la sincronización', async () => {
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({ providers: [{ provide: REMOTE_STORE, useValue: () => Promise.reject(new Error('sin SDK')) }] });
    const sync = TestBed.inject(SyncService);
    expect(await sync.signIn()).toBe('error');
    expect(sync.status()).toBe('off');
    expect(sync.message()).not.toBeNull();
  });
});
