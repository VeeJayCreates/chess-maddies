import { otherColor, type Color, type GameSnapshot } from '@chess/core';
import { StyleSheet, Text, View } from 'react-native';
import type { PieceTheme } from '../theme/board-themes';
import { radius, space, ui } from '../theme/ui';
import { PieceIcon } from './PieceIcon';

interface Props {
  name: string;
  color: Color;
  snapshot: GameSnapshot;
  status?: string;
  pieceTheme: PieceTheme;
}

/** One player's name, turn marker, and the pieces they have taken. */
export function PlayerBar({ name, color, snapshot, status, pieceTheme }: Props) {
  const active = !snapshot.result.over && snapshot.turn === color;
  const lead = color === 'w' ? snapshot.materialBalance : -snapshot.materialBalance;
  return (
    <View style={[styles.bar, active && styles.active]}>
      <View style={[styles.dot, { backgroundColor: color === 'w' ? '#F6F3EA' : '#101010' }]} />
      <Text style={styles.name} numberOfLines={1}>{name}</Text>
      {status !== undefined && <Text style={styles.status} numberOfLines={1}>{status}</Text>}
      <View style={styles.taken}>
        {snapshot.captured[color].map((type, i, all) => (
          <View key={i} style={{ marginLeft: i === 0 ? 0 : all[i - 1] === type ? -11 : -5 }}>
            <PieceIcon color={otherColor(color)} type={type} size={20} theme={pieceTheme} />
          </View>
        ))}
        {lead > 0 && <Text style={styles.lead}>+{lead}</Text>}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { flexDirection: 'row', alignItems: 'center', gap: space.s, minHeight: 44, paddingHorizontal: space.m, borderRadius: radius.s, backgroundColor: ui.surface, borderWidth: 1.5, borderColor: 'transparent' },
  active: { borderColor: ui.accent },
  dot: { width: 14, height: 14, borderRadius: 7, borderWidth: 1, borderColor: ui.muted },
  name: { color: ui.text, fontSize: 15, fontWeight: '700' },
  status: { color: ui.accent, fontSize: 13, flexShrink: 1 },
  taken: { flex: 1, flexDirection: 'row', justifyContent: 'flex-end', alignItems: 'center' },
  lead: { color: ui.muted, fontSize: 13, fontWeight: '700', marginLeft: space.xs },
});
