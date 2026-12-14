import { TestBed } from '@angular/core/testing';
import { PythonRunner } from '../core/python-runner';
import { RunnableCode } from './runnable-code';

describe('RunnableCode', () => {
  function setup(result = { ok: true, output: '3\n' }) {
    const run = vi.fn().mockResolvedValue(result);
    TestBed.configureTestingModule({ providers: [{ provide: PythonRunner, useValue: { run } }] });
    const fixture = TestBed.createComponent(RunnableCode);
    fixture.componentRef.setInput('code', 'print(1 + 2)');
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    return { el, run, fixture };
  }

  it('ejecuta el código editado y enseña lo que sale', async () => {
    const { el, run, fixture } = setup();
    const area = el.querySelector('textarea')!;
    area.value = 'print(2 + 2)';
    area.dispatchEvent(new Event('input'));
    (el.querySelector('[data-action="run"]') as HTMLButtonElement).click();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(run).toHaveBeenCalledWith('print(2 + 2)', expect.any(Function));
    expect(el.querySelector('.result')?.textContent).toContain('3');
  });

  it('un error sale marcado como error', async () => {
    const { el, fixture } = setup({ ok: false, output: "NameError: name 'x' is not defined" });
    (el.querySelector('[data-action="run"]') as HTMLButtonElement).click();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(el.querySelector('.result.error')?.textContent).toContain('NameError');
  });

  it('dice «Preparando Python…» hasta que el código arranca y luego «Ejecutando…»', async () => {
    let started!: () => void;
    let end!: (r: { ok: boolean; output: string }) => void;
    const run = vi.fn((_: string, onStart: () => void) => {
      started = onStart;
      return new Promise((r) => (end = r));
    });
    TestBed.configureTestingModule({ providers: [{ provide: PythonRunner, useValue: { run } }] });
    const fixture = TestBed.createComponent(RunnableCode);
    fixture.componentRef.setInput('code', 'import pandas');
    fixture.detectChanges();
    const button = fixture.nativeElement.querySelector('[data-action="run"]') as HTMLButtonElement;
    button.click();
    fixture.detectChanges();
    expect(button.textContent).toContain('Preparando Python');
    started();
    fixture.detectChanges();
    expect(button.textContent).toContain('Ejecutando');
    end({ ok: true, output: '' });
    await fixture.whenStable();
    fixture.detectChanges();
    expect(button.textContent).toContain('Ejecutar');
  });

  it('restaurar vuelve al código original', () => {
    const { el, fixture } = setup();
    const area = el.querySelector('textarea')!;
    area.value = 'otra cosa';
    area.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    (el.querySelector('[data-action="reset"]') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(el.querySelector('textarea')!.value).toBe('print(1 + 2)');
  });
});
