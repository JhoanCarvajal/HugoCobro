// Montos SIEMPRE en pesos colombianos enteros (sin centavos).
export function formatearMoneda(monto: number): string {
  const s = Math.trunc(Math.abs(monto)).toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return `${monto < 0 ? '-' : ''}$${s}`;
}

export function parsearMonto(texto: string): number | null {
  const digitos = texto.replace(/\D/g, '');
  if (!digitos) return null;
  return parseInt(digitos, 10);
}
