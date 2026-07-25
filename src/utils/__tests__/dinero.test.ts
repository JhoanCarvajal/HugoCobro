import { formatearMoneda, parsearMonto } from '../dinero';

describe('formatearMoneda', () => {
  it('separa miles con punto y antepone $', () => {
    expect(formatearMoneda(1234567)).toBe('$1.234.567');
    expect(formatearMoneda(5000)).toBe('$5.000');
    expect(formatearMoneda(0)).toBe('$0');
    expect(formatearMoneda(999)).toBe('$999');
  });
});

describe('parsearMonto', () => {
  it('extrae el entero de un texto con formato', () => {
    expect(parsearMonto('$1.234.567')).toBe(1234567);
    expect(parsearMonto('5000')).toBe(5000);
    expect(parsearMonto('')).toBeNull();
    expect(parsearMonto('abc')).toBeNull();
  });
});
