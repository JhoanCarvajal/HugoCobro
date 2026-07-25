import { agregarDias, hoyISO } from '../fecha';

describe('Utils - Fecha', () => {
  it('agregarDias suma días calendario sobre ISO', () => {
    expect(agregarDias('2026-07-01', 1)).toBe('2026-07-02');
    expect(agregarDias('2026-07-31', 1)).toBe('2026-08-01');
    expect(agregarDias('2026-12-31', 1)).toBe('2027-01-01');
    expect(agregarDias('2026-07-10', 0)).toBe('2026-07-10');
  });

  it('hoyISO devuelve YYYY-MM-DD', () => {
    expect(hoyISO('America/Bogota')).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });
});
