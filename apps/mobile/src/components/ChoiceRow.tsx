import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { font, radius, space, ui } from '../theme/ui';
import { Press } from './Press';
import { Text } from './Text';

interface Props<T extends string> {
  choices: readonly (readonly [T, string])[];
  value: T;
  onChange(value: T): void;
  label: string;
  /** A picture above each name. */
  picture?(id: T): ReactNode;
}

/** A row of options where exactly one is chosen. */
export function ChoiceRow<T extends string>({ choices, value, onChange, label, picture }: Props<T>) {
  return (
    <View style={styles.row} accessibilityRole="radiogroup" accessibilityLabel={label}>
      {choices.map(([id, name]) => {
        const chosen = id === value;
        return (
          <Press
            key={id}
            accessibilityRole="radio"
            accessibilityLabel={name}
            accessibilityState={{ checked: chosen }}
            onPress={() => onChange(id)}
            style={[styles.option, chosen && styles.chosen]}
          >
            <View style={styles.inside}>
              {picture?.(id)}
              <Text style={[styles.name, chosen && { color: ui.accentLight }]} numberOfLines={1}>{name}</Text>
            </View>
          </Press>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: 4, padding: 4, borderRadius: radius.s + 4, backgroundColor: 'rgba(0,0,0,0.28)' },
  option: { flex: 1, borderRadius: radius.s, borderWidth: 1, borderColor: 'transparent' },
  chosen: { borderColor: 'rgba(231,188,108,0.55)', backgroundColor: ui.raised },
  inside: { flexGrow: 1, minHeight: 44, paddingVertical: space.xs, alignItems: 'center', justifyContent: 'center', gap: 2 },
  name: { fontSize: 15, fontFamily: font.semi },
});
