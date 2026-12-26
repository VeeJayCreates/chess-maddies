import type { ReactNode } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { space, ui } from '../theme/ui';
import { Button } from './Button';

interface Props {
  title: string;
  detail?: string;
  busy?: boolean;
  /** The first action is the suggested one. */
  actions?: [label: string, onPress: () => void][];
  children?: ReactNode;
}

/** A full-screen state: loading, waiting, or something went wrong. */
export function Message({ title, detail, busy, actions = [], children }: Props) {
  return (
    <SafeAreaView style={styles.page} edges={['bottom', 'left', 'right']}>
      <View style={styles.column}>
        <Text style={styles.title} accessibilityRole="header">{title}</Text>
        {children}
        {detail && <Text style={styles.detail}>{detail}</Text>}
        {busy && <ActivityIndicator color={ui.accent} size="large" />}
        {actions.length > 0 && (
          <View style={styles.actions}>
            {actions.map(([label, onPress], i) => (
              <Button key={label} label={label} kind={i === 0 ? 'primary' : 'plain'} onPress={onPress} />
            ))}
          </View>
        )}
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: space.l },
  column: { width: '100%', maxWidth: 420, alignItems: 'center', gap: space.l },
  title: { color: ui.text, fontSize: 22, fontWeight: '700', textAlign: 'center' },
  detail: { color: ui.muted, fontSize: 16, lineHeight: 23, textAlign: 'center' },
  actions: { width: '100%', gap: space.s },
});
