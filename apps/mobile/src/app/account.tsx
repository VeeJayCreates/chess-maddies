import type { GameRecord } from '@chess/core';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useAccount } from '../account/AccountProvider';
import { ACCOUNT_ERROR } from '../account/api';
import { Avatar, AVATARS } from '../components/Avatar';
import { Button } from '../components/Button';
import { ConfirmDialog, type Confirmation } from '../components/ConfirmDialog';
import { Field } from '../components/Field';
import { RatingChart } from '../components/RatingChart';
import { SignInForm } from '../components/SignInForm';
import { resultText } from '../game/result-text';
import { radius, space, ui } from '../theme/ui';

export default function AccountScreen() {
  const { status } = useAccount();
  return (
    <SafeAreaView style={{ flex: 1 }} edges={['bottom', 'left', 'right']}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={styles.page} keyboardShouldPersistTaps="handled">
          {status === 'signed-out' && (
            <SignInForm reason="An account gives you a rating, your game history and a place on the leaderboard. You don't need one to play the computer or a friend." />
          )}
          {status === 'signed-in' && <Profile />}
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

function Profile() {
  const { me, api, setMe, signOut, refresh } = useAccount();
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [ask, setAsk] = useState<Confirmation | null>(null);
  const [games, setGames] = useState<GameRecord[] | null>(null);
  const [more, setMore] = useState(false);
  const [historyError, setHistoryError] = useState<string | null>(null);

  const loadGames = useCallback(
    async (before?: number) => {
      const result = await api!.games(before);
      setHistoryError(result.ok ? null : ACCOUNT_ERROR[result.error]);
      if (!result.ok) return;
      setGames((old) => (before && old ? [...old, ...result.data.games] : result.data.games));
      setMore(result.data.more);
    },
    [api],
  );
  useFocusEffect(
    useCallback(() => {
      void refresh();
      void loadGames();
    }, [refresh, loadGames]),
  );

  if (!me) return null;
  const stats = me.stats.standard;
  const rated = (games ?? []).flatMap((g) => (g.rated ? [g.rated] : [])).reverse();

  const save = async (change: { username?: string; avatar?: string }) => {
    const result = await api!.update(change);
    setError(result.ok ? null : ACCOUNT_ERROR[result.error]);
    if (result.ok) setMe(result.data);
    return result.ok;
  };

  return (
    <>
      <View style={styles.card}>
        <View style={styles.row}>
          <Avatar id={me.avatar} size={64} />
          <View style={{ flex: 1 }}>
            <Text style={styles.name} numberOfLines={1}>{me.username}</Text>
            {me.email && <Text style={styles.muted} numberOfLines={1}>{me.email}</Text>}
          </View>
          <Button
            label={editing ? 'Done' : 'Edit'}
            onPress={async () => {
              if (editing && name !== me.username && !(await save({ username: name.trim() }))) return;
              setName(me.username);
              setEditing(!editing);
            }}
          />
        </View>
        {editing && (
          <>
            <Field label="Username" value={name} onChangeText={setName} maxLength={20} autoCapitalize="none" />
            <View style={styles.avatars} accessibilityRole="radiogroup" accessibilityLabel="Picture">
              {AVATARS.map((id) => (
                <Pressable
                  key={id}
                  accessibilityRole="radio"
                  accessibilityState={{ checked: id === me.avatar }}
                  accessibilityLabel={`Picture ${AVATARS.indexOf(id) + 1}`}
                  onPress={() => save({ avatar: id })}
                  style={[styles.avatar, id === me.avatar && { borderColor: ui.accent }]}
                >
                  <Avatar id={id} size={40} />
                </Pressable>
              ))}
            </View>
          </>
        )}
        {error && <Text style={styles.error} accessibilityLiveRegion="polite">{error}</Text>}
      </View>

      <View style={styles.card}>
        <View style={styles.row}>
          <Stat label="Rating" value={stats.rating} strong />
          <Stat label="Won" value={stats.wins} />
          <Stat label="Lost" value={stats.losses} />
          <Stat label="Drawn" value={stats.draws} />
        </View>
        {rated.length > 1 && <RatingChart ratings={[rated[0]!.before, ...rated.map((r) => r.after)]} />}
        <Button label="Leaderboard" onPress={() => router.push('/leaderboard')} />
      </View>

      <View style={styles.card}>
        <Text style={styles.heading} accessibilityRole="header">Online games</Text>
        {historyError && <Text style={styles.error}>{historyError}</Text>}
        {games?.length === 0 && <Text style={styles.muted}>Games you play online while signed in appear here.</Text>}
        {games?.map((g) => <GameRow key={g.id} game={g} />)}
        {more && <Button label="Show older games" onPress={() => loadGames(games!.at(-1)!.endedAt)} />}
      </View>

      <Button label="Sign out" onPress={signOut} />
      <Button
        kind="danger"
        label="Delete account"
        onPress={() =>
          setAsk({
            title: 'Delete your account?',
            message: "Your name, email, rating and history are removed for good. People you played keep their games, without your name.",
            action: 'Delete',
            cancel: 'Keep it',
            onConfirm: async () => {
              const result = await api!.deleteAccount();
              if (result.ok) await signOut();
              else setError(ACCOUNT_ERROR[result.error]);
            },
          })
        }
      />
      <ConfirmDialog ask={ask} onClose={() => setAsk(null)} />
    </>
  );
}

function Stat({ label, value, strong }: { label: string; value: number; strong?: boolean }) {
  return (
    <View style={{ flex: 1, alignItems: 'center' }} accessible accessibilityLabel={`${label}: ${value}`}>
      <Text style={[styles.value, strong && { color: ui.accent }]}>{value}</Text>
      <Text style={styles.muted}>{label}</Text>
    </View>
  );
}

function GameRow({ game }: { game: GameRecord }) {
  const result = resultText({ over: true, winner: game.winner, reason: game.reason }, game.you)!;
  const change = game.rated && game.rated.after - game.rated.before;
  return (
    <View style={styles.game}>
      {game.opponent && <Avatar id={game.opponent.avatar} size={36} />}
      <View style={{ flex: 1 }}>
        <Text style={styles.gameTitle} numberOfLines={1}>{result.title} against {game.opponent?.name ?? 'a guest'}</Text>
        <Text style={styles.muted} numberOfLines={1}>
          {new Date(game.endedAt).toLocaleDateString()} · {game.moves} moves · {result.detail}
        </Text>
      </View>
      <Text style={styles.change}>{change === null ? 'Casual' : change > 0 ? `+${change}` : String(change)}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  page: { width: '100%', maxWidth: 560, alignSelf: 'center', padding: space.l, gap: space.l },
  card: { gap: space.m, padding: space.l, borderRadius: radius.m, backgroundColor: ui.surface },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.m },
  name: { color: ui.text, fontSize: 21, fontWeight: '800' },
  heading: { color: ui.text, fontSize: 18, fontWeight: '700' },
  muted: { color: ui.muted, fontSize: 13 },
  value: { color: ui.text, fontSize: 24, fontWeight: '800' },
  avatars: { flexDirection: 'row', flexWrap: 'wrap', gap: space.xs },
  avatar: { padding: 2, borderRadius: 14, borderWidth: 2, borderColor: 'transparent' },
  game: { flexDirection: 'row', alignItems: 'center', gap: space.m, minHeight: 48 },
  gameTitle: { color: ui.text, fontSize: 15, fontWeight: '600' },
  change: { color: ui.text, fontSize: 14, fontWeight: '700' },
  error: { color: ui.danger, fontSize: 14, lineHeight: 20 },
});
