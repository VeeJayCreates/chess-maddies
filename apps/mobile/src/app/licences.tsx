import { useMemo, useState } from 'react';
import { FlatList, Linking, StyleSheet, View } from 'react-native';
import { Button } from '../components/Button';
import { LICENCES } from '../licences.generated';
import { Screen } from '../components/Screen';
import { Text } from '../components/Text';
import { font, radius, space, ui } from '../theme/ui';

/** The GPL asks that people who get the app can also get its code. */
const SOURCE = 'https://github.com/VeeJayCreates/chess-maddies';

export default function LicencesScreen() {
  const [open, setOpen] = useState<string | null>(null);
  const shown = LICENCES.find((l) => l.name === open);
  // The GPL is long, so it's drawn a paragraph at a time.
  const paragraphs = useMemo(() => shown?.text.split(/\n\s*\n/) ?? [], [shown]);

  return (
    <Screen>
      <FlatList
        data={paragraphs}
        keyExtractor={(_, i) => String(i)}
        contentContainerStyle={styles.page}
        renderItem={({ item }) => <Text style={styles.text}>{item.replace(/\s+/g, ' ').trim()}</Text>}
        ListHeaderComponent={
          <View style={{ gap: space.m, marginBottom: space.m }}>
            {!shown && (
              <View style={styles.card}>
                <Text style={styles.name}>Chess Maddies</Text>
                <Text style={styles.text}>GPL-3.0. This app is free software: you may use, study, share and change its code.</Text>
                <Button label="Source code" onPress={() => Linking.openURL(SOURCE)} />
              </View>
            )}
            <Text style={styles.text}>It is built with the work of others, used under these licences.</Text>
            {LICENCES.filter((l) => !shown || l === shown).map((l) => (
              <View key={l.name} style={styles.card}>
                <Text style={styles.name}>{l.name}</Text>
                <Text style={styles.text}>{l.licence}</Text>
                <View style={styles.row}>
                  <Button grow label="Source" accessibilityLabel={`Source of ${l.name}`} onPress={() => Linking.openURL(l.source)} />
                  <Button
                    grow
                    label={shown ? 'Close' : 'Read licence'}
                    accessibilityLabel={shown ? 'Close licence' : `Read licence of ${l.name}`}
                    onPress={() => setOpen(shown ? null : l.name)}
                  />
                </View>
              </View>
            ))}
          </View>
        }
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  page: { width: '100%', maxWidth: 560, alignSelf: 'center', padding: space.l, gap: space.s },
  card: { gap: space.s, padding: space.l, borderRadius: radius.m, backgroundColor: ui.surface },
  name: { color: ui.text, fontSize: 16, fontFamily: font.bold },
  text: { color: ui.muted, fontSize: 14, lineHeight: 20 },
  row: { flexDirection: 'row', gap: space.s },
});
