import { StyleSheet, View } from 'react-native';
import Svg, { Circle, Polyline } from 'react-native-svg';
import { Text } from './Text';
import { ui } from '../theme/ui';

const W = 300;
const H = 90;
const PAD = 8;

/** Rating after each game, oldest first. */
export function RatingChart({ ratings }: { ratings: number[] }) {
  const low = Math.min(...ratings);
  const high = Math.max(...ratings);
  const x = (i: number) => PAD + (i / (ratings.length - 1)) * (W - 2 * PAD);
  const y = (r: number) => H - PAD - ((r - low) / Math.max(1, high - low)) * (H - 2 * PAD);
  const last = ratings.length - 1;
  return (
    <View
      style={styles.row}
      accessible
      accessibilityLabel={`Rating over the last ${last} rated games: from ${ratings[0]} to ${ratings[last]}, lowest ${low}, highest ${high}`}
    >
      <View style={styles.chart}>
        <Svg width="100%" height={H} viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none">
          <Polyline points={ratings.map((r, i) => `${x(i)},${y(r)}`).join(' ')} fill="none" stroke={ui.accent} strokeWidth={2} />
          <Circle cx={x(last)} cy={y(ratings[last]!)} r={4} fill={ui.accent} />
        </Svg>
      </View>
      <View style={styles.scale}>
        <Text style={styles.label}>{high}</Text>
        <Text style={styles.label}>{low}</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: 8 },
  chart: { flex: 1 },
  scale: { justifyContent: 'space-between' },
  label: { color: ui.muted, fontSize: 12 },
});
