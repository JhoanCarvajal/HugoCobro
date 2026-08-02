import { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { theme } from '../../theme';

export type BordeSeguro = 'top' | 'bottom';

export function paddingSafe(
  insets: { top: number; bottom: number },
  edges: BordeSeguro[] = ['top', 'bottom'],
) {
  return {
    paddingTop: edges.includes('top') ? insets.top : 0,
    paddingBottom: edges.includes('bottom') ? insets.bottom : 0,
  };
}

export function Screen(p: { children: ReactNode; sinPadding?: boolean; edges?: BordeSeguro[] }) {
  const insets = useSafeAreaInsets();
  return (
    <View style={[s.base, paddingSafe(insets, p.edges), !p.sinPadding && s.padding]}>
      {p.children}
    </View>
  );
}

const s = StyleSheet.create({
  base: { flex: 1, backgroundColor: theme.colors.fondo },
  padding: { paddingHorizontal: theme.spacing(4) },
});
