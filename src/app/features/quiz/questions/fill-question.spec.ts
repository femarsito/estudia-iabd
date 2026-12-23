import { TestBed } from '@angular/core/testing';
import { FillQuestion, normalizeCode } from './fill-question';
import { FillQ } from '../../../core/models';

const q: FillQ = {
  id: 'pia-ud04-q090',
  type: 'fill',
  prompt: 'Lee el CSV',
  code: "df = pd.___('ventas.csv')",
  answer: ['read_csv'],
  explanation: 'e',
  source: 's',
  difficulty: 1,
};

function setup() {
  const fixture = TestBed.createComponent(FillQuestion);
  fixture.componentRef.setInput('question', q);
  const emitted: boolean[] = [];
  fixture.componentInstance.answered.subscribe((r) => emitted.push(r.ok));
  fixture.detectChanges();
  const el = fixture.nativeElement as HTMLElement;
  const type = (value: string) => {
    const box = el.querySelector('input')!;
    box.value = value;
    box.dispatchEvent(new Event('input'));
    fixture.detectChanges();
  };
  const check = () => {
    el.querySelector<HTMLButtonElement>('[data-action="check"]')!.click();
    fixture.detectChanges();
  };
  return { el, type, check, emitted };
}

describe('FillQuestion', () => {
  it('pinta el código con el hueco como campo de texto', () => {
    const { el } = setup();
    expect(el.querySelector('pre')!.textContent).toContain("df = pd.");
    expect(el.querySelector('pre')!.textContent).toContain("('ventas.csv')");
    expect(el.querySelector<HTMLButtonElement>('[data-action="check"]')!.disabled).toBe(true);
  });

  it('acepta la respuesta con espacios de más', () => {
    const { type, check, emitted } = setup();
    type('  read_csv ');
    check();
    expect(emitted).toEqual([true]);
  });

  it('distingue mayúsculas y enseña la solución al fallar', () => {
    const { el, type, check, emitted } = setup();
    type('Read_CSV');
    check();
    expect(emitted).toEqual([false]);
    expect(el.textContent).toContain('Era: read_csv');
    expect(el.querySelector('input')!.disabled).toBe(true);
  });

  it('normaliza comillas y espacios', () => {
    expect(normalizeCode('df[ "edad" ]')).toBe(normalizeCode("df['edad']"));
  });

  it('no distingue tildes', () => {
    expect(normalizeCode('debil')).toBe(normalizeCode('débil'));
  });
});
