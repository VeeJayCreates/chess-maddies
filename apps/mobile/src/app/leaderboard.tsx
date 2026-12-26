import {
  LISTED_MIN_GAMES,
  LISTED_MIN_OPPONENTS,
  type City,
  type LeaderboardEntry,
  type LeaderboardScope,
} from '@chess/core';
import { useCallback, useEffect, useState } from 'react';
import { FlatList, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useAccount } from '../account/AccountProvider';
import { ACCOUNT_ERROR } from '../account/api';
import { roughLocation } from '../account/rough-location';
import { Avatar } from '../components/Avatar';
import { Button } from '../components/Button';
import { ChoiceRow } from '../components/ChoiceRow';
import { Field } from '../components/Field';
import { SignInForm } from '../components/SignInForm';
import { radius, space, ui } from '../theme/ui';

export default function LeaderboardScreen() {
  const { status, me } = useAccount();
  const [moving, setMoving] = useState(false);
  let body = null;
  if (status === 'signed-out') {
    body = <Page><SignInForm reason="Sign in to see the strongest players near you." /></Page>;
  } else if (me && (!me.city || moving)) {
    body = <Page><ChooseCity onDone={() => setMoving(false)} /></Page>;
  } else if (me) body = <Ranking onMove={() => setMoving(true)} />;
  return <SafeAreaView style={{ flex: 1 }} edges={['bottom', 'left', 'right']}>{body}</SafeAreaView>;
}

const Page = ({ children }: { children: React.ReactNode }) => (
  <ScrollView contentContainerStyle={styles.page} keyboardShouldPersistTaps="handled">{children}</ScrollView>
);

function ChooseCity({ onDone }: { onDone(): void }) {
  const { api, me, setMe } = useAccount();
  const [text, setText] = useState('');
  const [found, setFound] = useState<City[] | null>(null);
  const [chosen, setChosen] = useState<City | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [locating, setLocating] = useState(false);

  useEffect(() => {
    if (text.trim().length < 2) return setFound(null);
    let current = true;
    // Waits for a pause in typing before asking the server.
    const timer = setTimeout(async () => {
      const result = await api!.cities(text);
      if (!current) return;
      setFound(result.ok ? result.data.cities : null);
      setMessage(result.ok ? null : ACCOUNT_ERROR[result.error]);
    }, 300);
    return () => {
      current = false;
      clearTimeout(timer);
    };
  }, [text, api]);

  const locate = async () => {
    setLocating(true);
    setMessage(null);
    try {
      const at = await roughLocation();
      const result = at && (await api!.nearestCity(at.lat, at.lon));
      if (!result) setMessage('Location is turned off for this app. You can type your city instead.');
      else if (result.ok) setChosen(result.data.city);
      else setMessage(result.error === 'not-found' ? 'No city found near you. Type one instead.' : ACCOUNT_ERROR[result.error]);
    } catch {
      setMessage("Couldn't find your location. You can type your city instead.");
    }
    setLocating(false);
  };

  const join = async () => {
    const result = await api!.setCity(chosen!.id);
    if (!result.ok) return setMessage(ACCOUNT_ERROR[result.error]);
    setMe(result.data);
    onDone();
  };

  return (
    <View style={styles.card}>
      <Text style={styles.heading} accessibilityRole="header">{me?.city ? 'Change your city' : 'Join the leaderboard'}</Text>
      <Text style={styles.text}>
        Other players will see your name, picture, rating and results. Your city isn&apos;t shown, but people on the
        Nearby list will know you&apos;re in their area. Only the city you choose is saved, never your position, and you
        can leave at any time.
      </Text>
      {chosen ? (
        <>
          <Text style={styles.city}>{chosen.name}, {chosen.country}</Text>
          <Button kind="primary" label={me?.city ? 'Save' : 'Join with this city'} onPress={join} />
          <Button label="Choose another" onPress={() => setChosen(null)} />
        </>
      ) : (
        <>
          <Field label="Your city" value={text} onChangeText={setText} autoComplete="off" />
          {found?.length === 0 && <Text style={styles.text}>No city found. Try the nearest larger one.</Text>}
          {found?.map((c) => <Button key={c.id} label={`${c.name}, ${c.country}`} onPress={() => setChosen(c)} />)}
          <Button label={locating ? 'Finding your city…' : 'Use my approximate location'} disabled={locating} onPress={locate} />
          {me?.city && <Button label="Cancel" onPress={onDone} />}
        </>
      )}
      {message && <Text style={styles.error} accessibilityLiveRegion="polite">{message}</Text>}
    </View>
  );
}

const SCOPES: [LeaderboardScope, string][] = [['nearby', 'Nearby'], ['country', 'Country'], ['world', 'World']];

function Ranking({ onMove }: { onMove(): void }) {
  const { api, me, setMe } = useAccount();
  const [scope, setScope] = useState<LeaderboardScope>('nearby');
  const [entries, setEntries] = useState<LeaderboardEntry[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const fetchList = useCallback(async () => {
    const result = await api!.leaderboard(scope);
    return result.ok ? { entries: result.data.entries, error: null } : { entries: null, error: ACCOUNT_ERROR[result.error] };
  }, [api, scope]);

  useEffect(() => {
    let current = true;
    setEntries(null);
    void fetchList().then((r) => {
      if (!current) return;
      setEntries(r.entries);
      setError(r.error);
    });
    return () => {
      current = false;
    };
  }, [fetchList]);

  const refresh = async () => {
    setRefreshing(true);
    const r = await fetchList();
    if (r.entries) setEntries(r.entries);
    setError(r.error);
    setRefreshing(false);
  };
  const leave = async () => {
    const result = await api!.leaveLeaderboards();
    if (result.ok) setMe(result.data);
    else setError(ACCOUNT_ERROR[result.error]);
  };

  const mine = entries?.find((e) => e.you);
  return (
    <FlatList
      data={entries ?? []}
      keyExtractor={(e) => String(e.rank)}
      contentContainerStyle={styles.page}
      onRefresh={refresh}
      refreshing={refreshing}
      renderItem={({ item }) => <Row entry={item} />}
      ListHeaderComponent={
        <View style={{ gap: space.m }}>
          <ChoiceRow<LeaderboardScope> choices={SCOPES} value={scope} onChange={setScope} label="Area" />
          {error && <Text style={styles.error} accessibilityLiveRegion="polite">{error}</Text>}
          {mine && <Text style={styles.text}>You are number {mine.rank} of {entries!.length}.</Text>}
          {entries && !mine && (
            <Text style={styles.text}>
              You&apos;ll appear here after {LISTED_MIN_GAMES} rated games against at least {LISTED_MIN_OPPONENTS} different people.
            </Text>
          )}
          {entries?.length === 0 && <Text style={styles.text}>Nobody is listed here yet.</Text>}
        </View>
      }
      ListFooterComponent={
        <View style={{ gap: space.s, marginTop: space.m }}>
          <Button label={`Change city (${me!.city!.name})`} onPress={onMove} />
          <Button label="Leave the leaderboard" onPress={leave} />
        </View>
      }
    />
  );
}

function Row({ entry: e }: { entry: LeaderboardEntry }) {
  return (
    <View
      style={[styles.entry, e.you && { borderColor: ui.accent }]}
      accessible
      accessibilityLabel={`Number ${e.rank}, ${e.name}${e.you ? ', you' : ''}, rating ${e.rating}, ${e.wins} won, ${e.losses} lost, ${e.draws} drawn`}
    >
      <Text style={styles.rank}>{e.rank}</Text>
      <Avatar id={e.avatar} size={36} />
      <View style={{ flex: 1 }}>
        <Text style={styles.name} numberOfLines={1}>{e.name}</Text>
        <Text style={styles.small}>{e.wins} won · {e.losses} lost · {e.draws} drawn</Text>
      </View>
      <Text style={styles.rating}>{e.rating}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  page: { width: '100%', maxWidth: 560, alignSelf: 'center', padding: space.l, gap: space.s },
  card: { gap: space.m, padding: space.l, borderRadius: radius.m, backgroundColor: ui.surface },
  heading: { color: ui.text, fontSize: 18, fontWeight: '700' },
  text: { color: ui.muted, fontSize: 15, lineHeight: 21 },
  city: { color: ui.accent, fontSize: 22, fontWeight: '800' },
  error: { color: ui.danger, fontSize: 14, lineHeight: 20 },
  entry: { flexDirection: 'row', alignItems: 'center', gap: space.m, padding: space.s, borderRadius: radius.s, backgroundColor: ui.surface, borderWidth: 1.5, borderColor: 'transparent' },
  rank: { color: ui.muted, fontSize: 15, fontWeight: '700', minWidth: 30, textAlign: 'right' },
  name: { color: ui.text, fontSize: 16, fontWeight: '700' },
  small: { color: ui.muted, fontSize: 12 },
  rating: { color: ui.accent, fontSize: 18, fontWeight: '800' },
});
