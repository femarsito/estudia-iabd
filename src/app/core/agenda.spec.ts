import { Deadline, daysBetween, leftLabel, planKey, upcoming } from './agenda';

const d = (id: string, due: string): Deadline => ({ id, module: 'pia', title: id, due });

describe('agenda', () => {
  it('cuenta días naturales sin mirar la hora ni el cambio de hora', () => {
    expect(daysBetween('2026-12-13', '2026-12-16T23:55')).toBe(3);
    expect(daysBetween('2027-03-27', '2027-03-29')).toBe(2);
    expect(daysBetween('2026-12-17', '2026-12-16T23:55')).toBe(-1);
  });

  it('deja las entregas de hoy y quita las vencidas, ordenadas por fecha', () => {
    const list = [d('b', '2027-01-18T23:55'), d('vencida', '2026-12-01T23:55'), d('hoy', '2026-12-16T23:55')];
    expect(upcoming(list, '2026-12-16').map((x) => x.id)).toEqual(['hoy', 'b']);
  });

  it('habla como una persona', () => {
    expect(leftLabel(0)).toBe('Hoy');
    expect(leftLabel(1)).toBe('Mañana');
    expect(leftLabel(5)).toBe('Faltan 5 días');
  });

  it('guarda cada casilla con su fecha y posición', () => {
    expect(planKey('2026-12-14', 1)).toBe('plan:2026-12-14:1');
  });
});
