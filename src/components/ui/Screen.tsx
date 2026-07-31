import { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { theme } from '../../theme';

export function Screen(p: { children: ReactNode; sinPadding?: boolean }) {
  const insets = useSafeAreaInsets();
  return (
    <View
      style={[
        s.base,
        { paddingTop: insets.top, paddingBottom: insets.bottom },
        !p.sinPadding && s.padding,
      ]}
    >
      {p.children}
    </View>
  );
}

const s = StyleSheet.create({
  base: { flex: 1, backgroundColor: theme.colors.fondo },
  padding: { paddingHorizontal: theme.spacing(4) },
});
