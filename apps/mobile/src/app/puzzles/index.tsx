import { router } from 'expo-router';
import { ScrollView, StyleSheet, View } from 'react-native';
import { PieceArt } from '../../components/PieceArt';
import { Press } from '../../components/Press';
import { Screen } from '../../components/Screen';
import { Text } from '../../components/Text';
import { useProgress } from '../../learn/progress';
import { puzzlesIn, SETS } from '../../learn/puzzles';
import { useSettings } from '../../storage/SettingsProvider';
import { font, radius, space, ui } from '../../theme/ui';

export default function Puzzles() {
  const progress = useProgress();
  const { pieceTheme } = useSettings();
  return (
    <Screen>
      <ScrollView contentContainerStyle={styles.page}>
        <Text style={styles.intro}>Short positions with one best answer. They get harder as you go, and hints are always there.</Text>
        {SETS.map((s) => {
          const puzzles = puzzlesIn(s.id);
          const solved = puzzles.filter((p) => progress?.puzzles.includes(p.id)).length;
          return (
            <Press
              key={s.id}
              accessibilityRole="button"
              accessibilityLabel={`${s.title}. ${s.blurb}. ${solved} of ${puzzles.length} solved`}
              onPress={() => router.push(`/puzzles/${s.id}`)}
              style={styles.set}
            >
              <View style={styles.inside}>
                <View style={styles.piece}><PieceArt color="b" type={s.piece} size={56} theme={pieceTheme.id} /></View>
                <View style={{ flex: 1, gap: 2 }}>
                  <Text style={styles.name}>{s.title}</Text>
                  <Text style={styles.blurb}>{s.blurb}</Text>
                  <View style={styles.meterRow}>
                    <View style={styles.track}><View style={[styles.done, { width: `${(solved / puzzles.length) * 100}%` }]} /></View>
                    <Text style={styles.count}>{solved} of {puzzles.length}</Text>
                  </View>
                </View>
              </View>
            </Press>
          );
        })}
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  page: { width: '100%', maxWidth: 520, alignSelf: 'center', padding: space.l, gap: space.m },
  intro: { color: ui.muted, fontSize: 15, lineHeight: 21 },
  set: { borderRadius: radius.m, backgroundColor: ui.surface, borderWidth: 1, borderColor: ui.shine },
  inside: { flexDirection: 'row', alignItems: 'center', gap: space.m, padding: space.m },
  piece: { width: 60, height: 68, borderRadius: 14, backgroundColor: '#B8A27C', alignItems: 'center', justifyContent: 'flex-end', overflow: 'hidden' },
  name: { fontSize: 20, lineHeight: 26, fontFamily: font.display },
  blurb: { color: ui.muted, fontSize: 14, lineHeight: 19 },
  meterRow: { flexDirection: 'row', alignItems: 'center', gap: space.s, marginTop: 4 },
  track: { flex: 1, height: 6, borderRadius: 3, backgroundColor: 'rgba(0,0,0,0.35)', overflow: 'hidden' },
  done: { height: 6, borderRadius: 3, backgroundColor: ui.accent },
  count: { color: ui.accentLight, fontSize: 13, fontFamily: font.semi },
});
