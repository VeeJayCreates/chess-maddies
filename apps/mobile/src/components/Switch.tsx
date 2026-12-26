import { useEffect, useRef } from 'react';
import { Animated, Platform, StyleSheet, View } from 'react-native';
import { font, space, ui } from '../theme/ui';
import { Icon, type IconName } from './Icon';
import { Press } from './Press';
import { Text } from './Text';

/** A setting that is on or off. The whole row can be pressed. */
export function SwitchRow({ label, icon, value, onChange }: { label: string; icon: IconName; value: boolean; onChange(on: boolean): void }) {
  const at = useRef(new Animated.Value(value ? 1 : 0)).current;
  useEffect(() => {
    Animated.spring(at, { toValue: value ? 1 : 0, speed: 30, bounciness: 5, useNativeDriver: Platform.OS !== 'web' }).start();
  }, [value, at]);
  return (
    <Press accessibilityRole="switch" accessibilityLabel={label} accessibilityState={{ checked: value }} onPress={() => onChange(!value)}>
      <View style={styles.row}>
        <Icon name={icon} color={ui.accent} />
        <Text style={styles.label}>{label}</Text>
        <View style={[styles.track, value && { backgroundColor: ui.accent }]}>
          <Animated.View style={[styles.knob, { transform: [{ translateX: at.interpolate({ inputRange: [0, 1], outputRange: [0, 20] }) }] }]} />
        </View>
      </View>
    </Press>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: space.m, minHeight: 48 },
  label: { flex: 1, fontSize: 16, fontFamily: font.medium },
  track: { width: 50, height: 30, borderRadius: 15, padding: 3, backgroundColor: '#0A110E' },
  knob: { width: 24, height: 24, borderRadius: 12, backgroundColor: '#FFF8E8' },
});
