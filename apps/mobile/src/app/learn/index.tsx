import { router } from 'expo-router';
import { ScrollView, StyleSheet, View } from 'react-native';
import { Button } from '../../components/Button';
import { Icon } from '../../components/Icon';
import { PieceArt } from '../../components/PieceArt';
import { Press } from '../../components/Press';
import { Screen } from '../../components/Screen';
import { Text } from '../../components/Text';
import { LESSONS } from '../../learn/lessons';
import { useProgress } from '../../learn/progress';
import { useSettings } from '../../storage/SettingsProvider';
import { font, radius, space, ui } from '../../theme/ui';

export default function Learn() {
  const progress = useProgress();
  const { pieceTheme } = useSettings();
  const finished = new Set(progress?.lessons);
  const count = LESSONS.filter((l) => finished.has(l.id)).length;
  const next = LESSONS.find((l) => !finished.has(l.id));

  return (
    <Screen>
      <ScrollView contentContainerStyle={styles.page}>
        <Text style={styles.intro}>
          {count === 0
            ? 'Never played? Start at the top. Each lesson takes about a minute, and you make the moves yourself.'
            : count < LESSONS.length
              ? `${count} of ${LESSONS.length} lessons finished.`
              : "You've finished every lesson. Go back to any of them whenever you like."}
        </Text>
        {LESSONS.map((l, i) => {
          const done = finished.has(l.id);
          return (
            <Press
              key={l.id}
              accessibilityRole="button"
              accessibilityLabel={`Lesson ${i + 1}, ${l.title}. ${l.blurb}${done ? '. Finished' : ''}`}
              onPress={() => router.push(`/learn/${l.id}`)}
              style={[styles.lesson, l === next && styles.next]}
            >
              <View style={styles.inside}>
                <View style={styles.piece}><PieceArt color="w" type={l.piece} size={44} theme={pieceTheme.id} /></View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.name}>{l.title}</Text>
                  <Text style={styles.blurb}>{l.blurb}</Text>
                </View>
                <Icon name={done ? 'check' : 'next'} size={20} color={done ? ui.good : ui.muted} />
              </View>
            </Press>
          );
        })}
      </ScrollView>
      <View style={styles.footer}>
        <Button
          kind="primary"
          icon="play"
          label={!next ? 'Play a game' : count === 0 ? 'Start' : `Continue: ${next.title}`}
          onPress={() => router.push(next ? `/learn/${next.id}` : '/computer')}
        />
      </View>
    </Screen>
  );
}

const column = { width: '100%', maxWidth: 520, alignSelf: 'center' } as const;
const styles = StyleSheet.create({
  page: { ...column, padding: space.l, gap: space.s },
  intro: { color: ui.muted, fontSize: 15, lineHeight: 21, marginBottom: space.xs },
  lesson: { borderRadius: radius.s + 2, backgroundColor: ui.surface, borderWidth: 1.5, borderColor: ui.shine },
  next: { borderColor: ui.accent, backgroundColor: ui.raised },
  inside: { flexDirection: 'row', alignItems: 'center', gap: space.m, minHeight: 64, paddingRight: space.l, paddingLeft: space.s },
  piece: { width: 44, height: 44, borderRadius: 12, backgroundColor: '#3A5145', alignItems: 'center', justifyContent: 'flex-end', overflow: 'hidden' },
  name: { fontSize: 17, lineHeight: 22, fontFamily: font.semi },
  blurb: { color: ui.muted, fontSize: 14, lineHeight: 19 },
  footer: { ...column, paddingHorizontal: space.l, paddingVertical: space.m },
});
