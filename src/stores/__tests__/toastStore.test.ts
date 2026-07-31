import { useToastStore, toast } from '../toastStore';

beforeEach(() => useToastStore.getState().ocultar());

it('inicia oculto', () => {
  expect(useToastStore.getState().visible).toBe(false);
});

it('toast.exito muestra mensaje con tono exito', () => {
  toast.exito('Cobro registrado');
  const st = useToastStore.getState();
  expect(st.visible).toBe(true);
  expect(st.mensaje).toBe('Cobro registrado');
  expect(st.tono).toBe('exito');
});

it('toast.error usa tono error y ocultar cierra', () => {
  toast.error('Falló el cobro');
  expect(useToastStore.getState().tono).toBe('error');
  useToastStore.getState().ocultar();
  expect(useToastStore.getState().visible).toBe(false);
});
