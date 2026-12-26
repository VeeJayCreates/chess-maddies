import { Pressable, StyleSheet, Text } from 'react-native';
import { radius, space, ui } from '../theme/ui';

interface Props {
  label: string;
  onPress(): void;
  kind?: 'primary' | 'plain' | 'danger';
  disabled?: boolean;
  /** Share a row equally with its neighbours. */
  grow?: boolean;
}

export function Button({ label, onPress, kind = 'plain', disabled, grow }: Props) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: !!disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.base,
        kind === 'primary' && styles.primary,
        grow && { flex: 1 },
        (pressed || disabled) && { opacity: disabled ? 0.4 : 0.7 },
      ]}
    >
      <Text
        numberOfLines={1}
        style={[styles.text, kind === 'primary' && { color: ui.onAccent }, kind === 'danger' && { color: ui.danger }]}
      >
        {label}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: { minHeight: 48, paddingHorizontal: space.m, borderRadius: radius.s, backgroundColor: ui.raised, alignItems: 'center', justifyContent: 'center' },
  primary: { backgroundColor: ui.accent },
  text: { color: ui.text, fontSize: 15, fontWeight: '600' },
});
