import { parseRoomCode, RATED_PAIR_LIMIT, ROOM_CODE_LENGTH, type SideChoice } from '@chess/core';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useAccount } from '../../account/AccountProvider';
import { Button } from '../../components/Button';
import { ChoiceRow } from '../../components/ChoiceRow';
import { openRoom } from '../../online/open-room';
import { createRoom, joinRoom } from '../../online/rooms-api';
import { KEYS, load } from '../../storage/storage';
import { radius, space, ui } from '../../theme/ui';

const SIDES: [SideChoice, string][] = [['w', 'White'], ['random', 'Random'], ['b', 'Black']];
const KINDS = [['rated', 'Rated'], ['casual', 'Casual']] as const;

export default function OnlineLobby() {
  const [side, setSide] = useState<SideChoice>('random');
  const [kind, setKind] = useState<'rated' | 'casual'>('rated');
  const { status, me } = useAccount();
  const [typed, setTyped] = useState('');
  const [busy, setBusy] = useState<'create' | 'join' | null>(null);
  const [error, setError] = useState<{ on: 'create' | 'join'; text: string } | null>(null);
  const [last, setLast] = useState<string | null>(null);

  useFocusEffect(
    useCallback(() => {
      load<string>(KEYS.onlineRoom).then(setLast);
    }, []),
  );

  const run = async (on: 'create' | 'join', ask: Parameters<typeof openRoom>[0]) => {
    setBusy(on);
    setError(null);
    const text = await openRoom(ask);
    setBusy(null);
    if (text) setError({ on, text });
  };

  const join = () => {
    const code = parseRoomCode(typed);
    if (code) void run('join', (server, player) => joinRoom(server, player, code));
    else setError({ on: 'join', text: `Room codes have ${ROOM_CODE_LENGTH} letters and numbers.` });
  };

  return (
    <SafeAreaView style={{ flex: 1 }} edges={['bottom', 'left', 'right']}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={styles.page} keyboardShouldPersistTaps="handled">
          {last && (
            <Button
              label={`Return to room ${last}`}
              onPress={() => router.replace({ pathname: '/online/[code]', params: { code: last } })}
            />
          )}
          <View style={styles.card}>
            <Text style={styles.heading} accessibilityRole="header">Invite a friend</Text>
            <ChoiceRow<SideChoice> choices={SIDES} value={side} onChange={setSide} label="Your side" />
            {me && <ChoiceRow<'rated' | 'casual'> choices={KINDS} value={kind} onChange={setKind} label="Kind of game" />}
            {me && kind === 'rated' && (
              <Text style={styles.hint}>
                Ratings change only if your friend is signed in too, for up to {RATED_PAIR_LIMIT} games a day with the same person.
              </Text>
            )}
            {status === 'signed-out' && <Button label="Sign in to play rated games" onPress={() => router.push('/account')} />}
            <Button
              kind="primary"
              label={busy === 'create' ? 'Creating…' : 'Create a room'}
              disabled={busy !== null}
              onPress={() => run('create', (server, player) => createRoom(server, player, side, !!me && kind === 'rated'))}
            />
            {error?.on === 'create' && <Text style={styles.error} accessibilityLiveRegion="polite">{error.text}</Text>}
          </View>
          <View style={styles.card}>
            <Text style={styles.heading} accessibilityRole="header">Join a friend</Text>
            <TextInput
              value={typed}
              onChangeText={(t) => {
                setTyped(t.toUpperCase());
                setError(null);
              }}
              onSubmitEditing={join}
              placeholder="Room code"
              placeholderTextColor={ui.muted}
              accessibilityLabel="Room code"
              autoCapitalize="characters"
              autoCorrect={false}
              autoComplete="off"
              maxLength={ROOM_CODE_LENGTH + 4}
              returnKeyType="go"
              style={styles.input}
            />
            {error?.on === 'join' && <Text style={styles.error} accessibilityLiveRegion="polite">{error.text}</Text>}
            <Button label={busy === 'join' ? 'Joining…' : 'Join'} disabled={busy !== null || !typed} onPress={join} />
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  page: { width: '100%', maxWidth: 520, alignSelf: 'center', padding: space.l, gap: space.l },
  card: { gap: space.m, padding: space.l, borderRadius: radius.m, backgroundColor: ui.surface },
  heading: { color: ui.text, fontSize: 18, fontWeight: '700' },
  input: { minHeight: 56, borderRadius: radius.s, borderWidth: 1.5, borderColor: ui.line, backgroundColor: ui.bg, color: ui.text, fontSize: 24, fontWeight: '700', letterSpacing: 4, textAlign: 'center' },
  hint: { color: ui.muted, fontSize: 14, lineHeight: 20 },
  error: { color: ui.danger, fontSize: 14, lineHeight: 20 },
});
