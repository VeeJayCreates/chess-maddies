import { LinearGradient } from 'expo-linear-gradient';
import { StyleSheet, View } from 'react-native';
import { font, radius, space, ui } from '../theme/ui';
import { Icon, type IconName } from './Icon';
import { Press } from './Press';
import { Text } from './Text';

interface Props {
  label: string;
  onPress(): void;
  kind?: 'primary' | 'plain' | 'danger';
  icon?: IconName;
  disabled?: boolean;
  accessibilityLabel?: string;
  /** Share a row equally with its neighbours. */
  grow?: boolean;
}

const FILL = {
  primary: [ui.accentLight, ui.accent, ui.accentDark],
  plain: ['#30463B', '#25382F'],
  danger: ['#4A2B26', '#3A211E'],
} as const;
const INK = { primary: ui.onAccent, plain: ui.text, danger: ui.danger } as const;

export function Button({ label, onPress, kind = 'plain', icon, disabled, grow, accessibilityLabel }: Props) {
  return (
    <Press
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={{ disabled: !!disabled }}
      disabled={disabled}
      onPress={onPress}
      style={[styles.outer, grow && { flex: 1 }]}
    >
      <LinearGradient colors={FILL[kind]} style={styles.fill}>
        <View style={[styles.edge, kind === 'primary' && { borderColor: 'rgba(255,255,255,0.45)' }]} />
        {icon && <Icon name={icon} size={20} color={INK[kind]} />}
        <Text numberOfLines={1} style={[styles.text, { color: INK[kind] }]}>{label}</Text>
      </LinearGradient>
    </Press>
  );
}

/** A picture with a word under it, for the row of actions below a game. */
export function ToolButton({ label, icon, onPress, danger, on, disabled, accessibilityLabel }: {
  label: string;
  icon: IconName;
  onPress(): void;
  danger?: boolean;
  /** Lit up, for things that are switched on. */
  on?: boolean;
  disabled?: boolean;
  accessibilityLabel?: string;
}) {
  const color = danger ? ui.danger : on ? ui.accent : ui.text;
  return (
    <Press
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={{ disabled: !!disabled }}
      disabled={disabled}
      onPress={onPress}
      style={{ flex: 1 }}
    >
      <View style={styles.tool}>
        <Icon name={icon} size={22} color={color} />
        <Text numberOfLines={1} maxFontSizeMultiplier={1.2} style={[styles.toolText, { color }]}>{label}</Text>
      </View>
    </Press>
  );
}

const styles = StyleSheet.create({
  outer: { borderRadius: radius.s, shadowColor: '#000', shadowOpacity: 0.3, shadowRadius: 6, shadowOffset: { width: 0, height: 3 } },
  fill: { flexGrow: 1, minHeight: 50, paddingHorizontal: space.l, borderRadius: radius.s, flexDirection: 'row', gap: space.s, alignItems: 'center', justifyContent: 'center' },
  edge: { ...StyleSheet.absoluteFill, borderRadius: radius.s, borderWidth: 1, borderColor: ui.shine },
  text: { fontSize: 16, fontFamily: font.semi, flexShrink: 1 },
  tool: { minHeight: 54, alignItems: 'center', justifyContent: 'center', gap: 3 },
  toolText: { fontSize: 12, fontFamily: font.medium },
});
