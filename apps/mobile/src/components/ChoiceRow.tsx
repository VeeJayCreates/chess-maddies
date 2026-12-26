import { Pressable, StyleSheet, Text, View } from 'react-native';
import { radius, space, ui } from '../theme/ui';

interface Props<T extends string> {
  choices: readonly (readonly [T, string])[];
  value: T;
  onChange(value: T): void;
  label: string;
}

/** A row of options where exactly one is chosen. */
export function ChoiceRow<T extends string>({ choices, value, onChange, label }: Props<T>) {
  return (
    <View style={styles.row} accessibilityRole="radiogroup" accessibilityLabel={label}>
      {choices.map(([id, name]) => (
        <Pressable
          key={id}
          accessibilityRole="radio"
          accessibilityState={{ checked: id === value }}
          onPress={() => onChange(id)}
          style={[styles.option, id === value && styles.chosen]}
        >
          <Text style={styles.name} numberOfLines={1}>{name}</Text>
        </Pressable>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: space.s },
  option: { flex: 1, minHeight: 48, paddingHorizontal: space.xs, alignItems: 'center', justifyContent: 'center', borderRadius: radius.s, backgroundColor: ui.bg, borderWidth: 1.5, borderColor: ui.line },
  chosen: { borderColor: ui.accent, backgroundColor: ui.raised },
  name: { color: ui.text, fontSize: 15, fontWeight: '700' },
});
