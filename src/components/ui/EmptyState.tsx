import React from 'react';
import { View, Text } from 'react-native';
import { theme } from '../../theme';
import { Icono, type NombreIcono } from './Icono';
import { Button } from './Button';

export interface EmptyStateProps {
  icono: NombreIcono;
  titulo: string;
  descripcion?: string;
  accion?: {
    titulo: string;
    onPress: () => void;
  };
}

export const EmptyState: React.FC<EmptyStateProps> = ({
  icono,
  titulo,
  descripcion,
  accion,
}) => {
  return (
    <View
      testID="empty-state"
      style={{
        alignItems: 'center',
        justifyContent: 'center',
        paddingHorizontal: theme.spacing(6),
        paddingVertical: theme.spacing(8),
      }}
    >
      <Icono
        testID="empty-state-icon"
        nombre={icono}
        tamaño={theme.iconSize.xl}
        color={theme.colors.textoSuave}
      />
      <Text
        style={{
          fontSize: theme.fontSize.lg,
          fontWeight: '600',
          color: theme.colors.texto,
          marginTop: theme.spacing(4),
          textAlign: 'center',
        }}
      >
        {titulo}
      </Text>
      {descripcion && (
        <Text
          style={{
            fontSize: theme.fontSize.sm,
            color: theme.colors.textoSuave,
            marginTop: theme.spacing(2),
            textAlign: 'center',
          }}
        >
          {descripcion}
        </Text>
      )}
      {accion && (
        <View style={{ marginTop: theme.spacing(6), width: '100%' }}>
          <Button
            titulo={accion.titulo}
            onPress={accion.onPress}
            icono="agregar"
          />
        </View>
      )}
    </View>
  );
};
