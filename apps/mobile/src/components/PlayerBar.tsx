import { otherColor, type Color, type GameSnapshot } from '@chess/core';
import { useEffect, useRef } from 'react';
import { Animated, Platform, StyleSheet, View } from 'react-native';
import type { PieceTheme } from '../theme/board-themes';
import { font, radius, space, ui } from '../theme/ui';
import { PieceArt } from './PieceArt';
import { PieceIcon } from './PieceIcon';
import { Text } from './Text';

interface Props {
  name: string;
  color: Color;
  snapshot: GameSnapshot;
  status?: string;
  /** Draws attention to the status. */
  alert?: boolean;
  pieceTheme: PieceTheme;
}

/** One player: their king, name, whose turn it is, and the pieces they have taken. */
export function PlayerBar({ name, color, snapshot, status, alert, pieceTheme }: Props) {
  const active = !snapshot.result.over && snapshot.turn === color;
  const lead = color === 'w' ? snapshot.materialBalance : -snapshot.materialBalance;
  const glow = useRef(new Animated.Value(active ? 1 : 0)).current;
  useEffect(() => {
    Animated.timing(glow, { toValue: active ? 1 : 0, duration: 260, useNativeDriver: Platform.OS !== 'web' }).start();
  }, [active, glow]);
  return (
    <View style={styles.bar}>
      <Animated.View style={[styles.glow, { opacity: glow }]} />
      <View style={[styles.seat, { backgroundColor: color === 'w' ? '#3C5247' : '#C9B48C' }]}>
        <PieceArt color={color} type="k" theme={pieceTheme.id} size={40} />
      </View>
      <View style={{ flex: 1, gap: 1 }}>
        <Text style={styles.name} numberOfLines={1} maxFontSizeMultiplier={1.2}>{name}</Text>
        {(snapshot.captured[color].length > 0 || lead > 0) && (
          <View style={styles.taken}>
            {snapshot.captured[color].map((type, i, all) => (
              <View key={i} style={{ marginLeft: i === 0 ? -2 : all[i - 1] === type ? -10 : -4 }}>
                <PieceIcon color={otherColor(color)} type={type} size={18} theme={pieceTheme} />
              </View>
            ))}
            {lead > 0 && <Text style={styles.lead}>+{lead}</Text>}
          </View>
        )}
      </View>
      {status !== undefined && (
        <View style={[styles.chip, alert && { backgroundColor: '#8E2A20' }]}>
          <Text style={[styles.status, alert && { color: '#FFE9E2' }]} numberOfLines={1} maxFontSizeMultiplier={1.2}>{status}</Text>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { flexDirection: 'row', alignItems: 'center', gap: space.m, height: 56, paddingLeft: space.s, paddingRight: space.m, borderRadius: radius.s + 2, backgroundColor: ui.surface, borderWidth: 1, borderColor: ui.shine },
  glow: { ...StyleSheet.absoluteFill, borderRadius: radius.s + 2, borderWidth: 1.5, borderColor: ui.accent, backgroundColor: 'rgba(231,188,108,0.09)' },
  seat: { width: 40, height: 40, borderRadius: 11, alignItems: 'center', justifyContent: 'flex-end', overflow: 'hidden' },
  name: { fontSize: 16, lineHeight: 21, fontFamily: font.semi },
  taken: { flexDirection: 'row', alignItems: 'center', height: 18 },
  lead: { color: ui.muted, fontSize: 12, fontFamily: font.semi, marginLeft: space.xs },
  chip: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 20, backgroundColor: 'rgba(231,188,108,0.14)' },
  status: { color: ui.accentLight, fontSize: 13, fontFamily: font.semi },
});
