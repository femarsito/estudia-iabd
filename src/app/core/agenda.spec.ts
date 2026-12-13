import { Agenda, Deadline, agendaCard, daysBetween, leftLabel, planKey, upcoming } from './agenda';
import { emptyProgress } from './progress-codec';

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

  it('guarda cada casilla con su fecha y su texto, no con su posición', () => {
    expect(planKey('2026-12-14', { t: 'Lee PIA UD3', min: 30 })).toBe('plan:2026-12-14:Lee PIA UD3');
  });
});

describe('agendaCard', () => {
  const base: Agenda = {
    checked: '2026-12-13',
    deadlines: [{ id: 'saa-t2', module: 'saa', title: 'Tarea 2', due: '2026-12-21T23:55' }],
    exams: { summary: '', facts: [], modules: [] },
    notes: [],
    plan: { note: '', days: [{ date: '2026-12-17', items: [{ t: 'KNN', min: 30 }, { t: 'Árbol', min: 30 }] }] },
  };

  it('avisa de la entrega si quedan 3 días o menos, aunque haya plan', () => {
    const card = agendaCard({ ...base, plan: { note: '', days: [{ date: '2026-12-19', items: [{ t: 'x', min: 5 }] }] } }, '2026-12-19', emptyProgress());
    expect(card).toEqual(expect.objectContaining({ title: 'SAA: Tarea 2', badge: 2, urgent: true }));
  });

  it('si no corre prisa, enseña lo que queda del plan de hoy', () => {
    const p = { ...emptyProgress(), plan: { [planKey('2026-12-17', { t: 'KNN', min: 30 })]: { done: true, at: 1 } } };
    expect(agendaCard(base, '2026-12-17', p)).toEqual({ title: 'Plan de hoy', sub: 'Árbol', badge: '1/2', urgent: false });
  });

  it('sin plan para hoy enseña la próxima entrega; sin nada, no hay tarjeta', () => {
    expect(agendaCard(base, '2026-12-15', emptyProgress())?.urgent).toBe(false);
    expect(agendaCard({ ...base, deadlines: [] }, '2026-12-15', emptyProgress())).toBeNull();
  });
});
