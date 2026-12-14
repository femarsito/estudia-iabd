import { PythonRunner } from './python-runner';

/** Worker de mentira: guarda lo que se le manda y deja contestar desde el test. */
class FakeWorker extends EventTarget {
  static last: FakeWorker;
  sent: { id: number; code: string }[] = [];
  terminated = false;
  constructor() {
    super();
    FakeWorker.last = this;
  }
  postMessage(m: { id: number; code: string }) {
    this.sent.push(m);
  }
  terminate() {
    this.terminated = true;
  }
  reply(data: object) {
    this.dispatchEvent(new MessageEvent('message', { data }));
  }
}

describe('PythonRunner', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.stubGlobal('Worker', FakeWorker);
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('no corta mientras descarga paquetes: los 10 s cuentan desde que el código empieza', async () => {
    const runner = new PythonRunner();
    const first = runner.run('print(1)');
    await vi.advanceTimersByTimeAsync(0);
    FakeWorker.last.reply({ id: 1, phase: 'started' });
    FakeWorker.last.reply({ id: 1, ok: true, output: '1\n' });
    await first;

    const done = vi.fn();
    runner.run('import pandas').then(done);
    await vi.advanceTimersByTimeAsync(0);
    await vi.advanceTimersByTimeAsync(30_000); // bajando pandas
    expect(done).not.toHaveBeenCalled();
    FakeWorker.last.reply({ id: 2, phase: 'started' });
    await vi.advanceTimersByTimeAsync(5_000);
    FakeWorker.last.reply({ id: 2, ok: true, output: 'ok\n' });
    await vi.advanceTimersByTimeAsync(0);
    expect(done).toHaveBeenCalledWith({ ok: true, output: 'ok\n' });
  });

  it('corta un bucle infinito a los 10 s de empezar', async () => {
    const runner = new PythonRunner();
    const done = vi.fn();
    runner.run('while True: pass').then(done);
    await vi.advanceTimersByTimeAsync(0);
    FakeWorker.last.reply({ id: 1, phase: 'started' });
    await vi.advanceTimersByTimeAsync(10_001);
    expect(done).toHaveBeenCalledWith(expect.objectContaining({ ok: false }));
    expect(FakeWorker.last.terminated).toBe(true);
  });

  it('dos ejecuciones seguidas van en cola: la segunda no empieza hasta que acaba la primera', async () => {
    const runner = new PythonRunner();
    const second = vi.fn();
    runner.run('a');
    await vi.advanceTimersByTimeAsync(0);
    runner.run('b').then(second);
    await vi.advanceTimersByTimeAsync(0);
    expect(FakeWorker.last.sent.map((m) => m.code)).toEqual(['a']);
    FakeWorker.last.reply({ id: 1, ok: true, output: 'A' });
    await vi.advanceTimersByTimeAsync(0);
    expect(FakeWorker.last.sent.map((m) => m.code)).toEqual(['a', 'b']);
    FakeWorker.last.reply({ id: 2, ok: true, output: 'B' });
    await vi.advanceTimersByTimeAsync(0);
    expect(second).toHaveBeenCalledWith({ ok: true, output: 'B' });
  });

  it('si la primera se corta, la que esperaba sigue en un worker nuevo', async () => {
    const runner = new PythonRunner();
    const second = vi.fn();
    runner.run('while True: pass');
    await vi.advanceTimersByTimeAsync(0);
    const first = FakeWorker.last;
    first.reply({ id: 1, phase: 'started' });
    runner.run('print(2)').then(second);
    await vi.advanceTimersByTimeAsync(0);
    await vi.advanceTimersByTimeAsync(10_001);
    expect(first.terminated).toBe(true);
    expect(FakeWorker.last).not.toBe(first);
    FakeWorker.last.reply({ id: 2, ok: true, output: '2\n' });
    await vi.advanceTimersByTimeAsync(0);
    expect(second).toHaveBeenCalledWith({ ok: true, output: '2\n' });
  });

  it('si el worker no llega a cargar, avisa en el momento y la siguiente vez lo vuelve a crear', async () => {
    const runner = new PythonRunner();
    const done = vi.fn();
    runner.run('print(1)').then(done);
    await vi.advanceTimersByTimeAsync(0);
    const broken = FakeWorker.last;
    broken.dispatchEvent(new Event('error'));
    await vi.advanceTimersByTimeAsync(0);
    expect(done).toHaveBeenCalledWith(expect.objectContaining({ ok: false }));
    runner.run('print(1)');
    await vi.advanceTimersByTimeAsync(0);
    expect(FakeWorker.last).not.toBe(broken);
  });

  it('también se rinde si la preparación no acaba nunca', async () => {
    const runner = new PythonRunner();
    const done = vi.fn();
    runner.run('import pandas').then(done);
    await vi.advanceTimersByTimeAsync(0);
    await vi.advanceTimersByTimeAsync(120_001);
    expect(done).toHaveBeenCalledWith(expect.objectContaining({ ok: false }));
  });
});
