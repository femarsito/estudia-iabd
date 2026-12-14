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
    FakeWorker.last.reply({ id: 1, phase: 'started' });
    FakeWorker.last.reply({ id: 1, ok: true, output: '1\n' });
    await first;

    const done = vi.fn();
    runner.run('import pandas').then(done);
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
    FakeWorker.last.reply({ id: 1, phase: 'started' });
    await vi.advanceTimersByTimeAsync(10_001);
    expect(done).toHaveBeenCalledWith(expect.objectContaining({ ok: false }));
    expect(FakeWorker.last.terminated).toBe(true);
  });

  it('también se rinde si la preparación no acaba nunca', async () => {
    const runner = new PythonRunner();
    const done = vi.fn();
    runner.run('import pandas').then(done);
    await vi.advanceTimersByTimeAsync(120_001);
    expect(done).toHaveBeenCalledWith(expect.objectContaining({ ok: false }));
  });
});
