import { ONLINE_WIN_POINTS, type City, type LeaderboardEntry, type LeaderboardScope } from '@chess/core';
import { useCallback, useEffect, useState } from 'react';
import { FlatList, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useAccount } from '../account/AccountProvider';
import { ACCOUNT_ERROR } from '../account/api';
import { roughLocation } from '../account/rough-location';
import { Avatar } from '../components/Avatar';
import { Button } from '../components/Button';
import { ConfirmDialog, type Confirmation } from '../components/ConfirmDialog';
import { ChoiceRow } from '../components/ChoiceRow';
import { Field } from '../components/Field';
import { SignInForm } from '../components/SignInForm';
import { Card, Heading, Screen } from '../components/Screen';
import { Text } from '../components/Text';
import { kept } from '../points/ledger';
import { usePoints } from '../points/PointsProvider';
import { font, radius, space, ui } from '../theme/ui';

export default function LeaderboardScreen() {
  const { status, me } = useAccount();
  const { total } = usePoints();
  const [moving, setMoving] = useState(false);
  let body = null;
  if (status === 'signed-out') {
    body = <Page><SignInForm reason={`${kept(total)}Sign in to see the top players near you.`} /></Page>;
  } else if (me && (!me.city || moving)) {
    body = <Page><ChooseCity onDone={() => setMoving(false)} /></Page>;
  } else if (me) body = <Ranking onMove={() => setMoving(true)} />;
  return <Screen>{body}</Screen>;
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
    <Card>
      <Heading>{me?.city ? 'Change your city' : 'Join the leaderboard'}</Heading>
      <Text style={styles.text}>
        Other players will see your name, picture, points and rating. Your city isn&apos;t shown, but people on the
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
    </Card>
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

  const [ask, setAsk] = useState<Confirmation | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const report = (name: string) =>
    setAsk({
      title: `Report ${name}?`,
      message: 'Report this name if it is offensive or pretends to be someone else. It is replaced once several players have reported it.',
      action: 'Report',
      cancel: 'Cancel',
      onConfirm: async () => {
        const result = await api!.reportName(name);
        setNote(result.ok ? 'Thank you. The name has been reported.' : ACCOUNT_ERROR[result.error]);
      },
    });

  const mine = entries?.find((e) => e.you);
  return (
    <>
    <FlatList
      data={entries ?? []}
      keyExtractor={(e) => String(e.rank)}
      contentContainerStyle={styles.page}
      onRefresh={refresh}
      refreshing={refreshing}
      renderItem={({ item }) => <Row entry={item} onReport={() => report(item.name)} />}
      ListHeaderComponent={
        <View style={{ gap: space.m }}>
          <ChoiceRow<LeaderboardScope> choices={SCOPES} value={scope} onChange={setScope} label="Area" />
          {error && <Text style={styles.error} accessibilityLiveRegion="polite">{error}</Text>}
          {note && <Text style={styles.text} accessibilityLiveRegion="polite">{note}</Text>}
          {mine && <Text style={styles.text}>You are number {mine.rank} of {entries!.length}.</Text>}
          {entries && !mine && (
            <Text style={styles.text}>
              {me!.points > 0
                ? 'Only the top 500 are shown. Keep playing to join them.'
                : `You'll appear here once you earn points. Beat the computer for up to 80, or a friend online for ${ONLINE_WIN_POINTS}.`}
            </Text>
          )}
          {entries?.some((e) => !e.you) && <Text style={styles.text}>Tap a player to report an offensive name.</Text>}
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
    <ConfirmDialog ask={ask} onClose={() => setAsk(null)} />
    </>
  );
}

function Row({ entry: e, onReport }: { entry: LeaderboardEntry; onReport(): void }) {
  return (
    <Pressable
      disabled={e.you}
      onPress={onReport}
      accessibilityHint={e.you ? undefined : 'Report this name'}
      style={[styles.entry, e.you && { borderColor: ui.accent }]}
      accessible
      accessibilityLabel={`Number ${e.rank}, ${e.name}${e.you ? ', you' : ''}, ${e.points} points${e.rating === null ? '' : `, rating ${e.rating}`}`}
    >
      <Text style={styles.rank}>{e.rank}</Text>
      <Avatar id={e.avatar} size={36} />
      <View style={{ flex: 1 }}>
        <Text style={styles.name} numberOfLines={1}>{e.name}</Text>
        {e.rating !== null && <Text style={styles.small}>Rating {e.rating}</Text>}
      </View>
      <Text style={styles.points}>{e.points.toLocaleString()} <Text style={styles.small}>pts</Text></Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  page: { width: '100%', maxWidth: 560, alignSelf: 'center', padding: space.l, gap: space.s },
  text: { color: ui.muted, fontSize: 15, lineHeight: 21 },
  city: { color: ui.accent, fontSize: 22, fontFamily: font.bold },
  error: { color: ui.danger, fontSize: 14, lineHeight: 20 },
  entry: { flexDirection: 'row', alignItems: 'center', gap: space.m, padding: space.s, borderRadius: radius.s, backgroundColor: ui.surface, borderWidth: 1.5, borderColor: 'transparent' },
  rank: { color: ui.muted, fontSize: 15, fontFamily: font.bold, minWidth: 30, textAlign: 'right' },
  name: { color: ui.text, fontSize: 16, fontFamily: font.bold },
  small: { color: ui.muted, fontSize: 12 },
  points: { color: ui.accent, fontSize: 18, fontFamily: font.bold },
});
