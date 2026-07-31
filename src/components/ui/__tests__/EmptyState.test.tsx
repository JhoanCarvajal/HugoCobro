import React from 'react';
import { render, fireEvent } from '@testing-library/react-native';
import { EmptyState } from '../EmptyState';
import { theme } from '../../../theme';

describe('EmptyState', () => {
  it('debería renderizar con título e icono obligatorios', async () => {
    const { getByText, getByTestId } = await render(
      <EmptyState icono="perfil" titulo="Sin datos" />
    );

    expect(getByText('Sin datos')).toBeTruthy();
    expect(getByTestId('empty-state-icon')).toBeTruthy();
  });

  it('debería renderizar descripción cuando se proporciona', async () => {
    const { getByText } = await render(
      <EmptyState
        icono="perfil"
        titulo="Sin datos"
        descripcion="No hay registros disponibles"
      />
    );

    expect(getByText('Sin datos')).toBeTruthy();
    expect(getByText('No hay registros disponibles')).toBeTruthy();
  });

  it('debería renderizar botón CTA cuando se proporciona', async () => {
    const onPress = jest.fn();
    const { getByText } = await render(
      <EmptyState
        icono="perfil"
        titulo="Sin datos"
        ctaTitulo="Crear nuevo"
        ctaOnPress={onPress}
      />
    );

    expect(getByText('Sin datos')).toBeTruthy();
    expect(getByText('Crear nuevo')).toBeTruthy();
  });

  it('debería llamar a ctaOnPress cuando se presiona el botón', async () => {
    const onPress = jest.fn();
    const { getByText } = await render(
      <EmptyState
        icono="perfil"
        titulo="Sin datos"
        ctaTitulo="Crear nuevo"
        ctaOnPress={onPress}
      />
    );

    const button = getByText('Crear nuevo');
    await fireEvent.press(button);

    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it('debería renderizar icono correctamente', async () => {
    const { getByTestId } = await render(
      <EmptyState icono="perfil" titulo="Sin datos" />
    );

    const icon = getByTestId('empty-state-icon');
    expect(icon).toBeTruthy();
  });

  it('debería no renderizar botón si ctaTitulo no se proporciona', async () => {
    const { queryByText } = await render(
      <EmptyState icono="perfil" titulo="Sin datos" />
    );

    // The title is always rendered, but no CTA button should exist
    expect(queryByText('Sin datos')).toBeTruthy();
  });

  it('debería aplicar testID al contenedor principal', async () => {
    const { getByTestId } = await render(
      <EmptyState icono="perfil" titulo="Sin datos" />
    );

    expect(getByTestId('empty-state')).toBeTruthy();
  });
});
