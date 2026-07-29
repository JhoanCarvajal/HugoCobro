import { ETIQUETA_ALERTA } from '../etiquetas';

it('etiqueta en español para cada tipo de alerta', () => {
  expect(ETIQUETA_ALERTA.SOBREPAGO).toBe('Sobrepago');
  expect(ETIQUETA_ALERTA.CREDITO_INEXISTENTE).toBe('Crédito inexistente');
});
