import { LinearGradient } from 'expo-linear-gradient';
import type { ReactNode } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { SafeAreaView, type Edge } from 'react-native-safe-area-context';
import { font, radius, space, ui } from '../theme/ui';
import { Text } from './Text';

const BELOW_HEADER: readonly Edge[] = ['bottom', 'left', 'right'];

/** The background every screen shares: green baize, lit from above. */
export function Screen({ children, edges = BELOW_HEADER }: { children: ReactNode; edges?: readonly Edge[] }) {
  return (
    <LinearGradient colors={[ui.bgTop, ui.bg, '#0A110E']} locations={[0, 0.55, 1]} style={{ flex: 1, overflow: 'hidden' }}>
      <SafeAreaView style={{ flex: 1 }} edges={edges}>{children}</SafeAreaView>
    </LinearGradient>
  );
}

export function Card({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  return <View style={[styles.card, style]}>{children}</View>;
}

export function Heading({ children }: { children: ReactNode }) {
  return <Text style={styles.heading} accessibilityRole="header">{children}</Text>;
}

const styles = StyleSheet.create({
  card: { gap: space.m, padding: space.l, borderRadius: radius.m, backgroundColor: ui.surface, borderWidth: 1, borderColor: ui.shine },
  heading: { fontSize: 22, lineHeight: 28, fontFamily: font.display },
});
