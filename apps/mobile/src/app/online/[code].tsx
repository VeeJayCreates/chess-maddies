import { otherColor, parseRoomCode, RATED_MIN_PLIES, RATED_PAIR_LIMIT, type Color, type RoomView } from '@chess/core';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useEffect, useState, useSyncExternalStore } from 'react';
import { AppState, Share, StyleSheet, Text } from 'react-native';
import { Button } from '../../components/Button';
import { ConfirmDialog, type Confirmation } from '../../components/ConfirmDialog';
import { Banner, ButtonRow, GameTable } from '../../components/GameTable';
import { Message } from '../../components/Message';
import { resultText } from '../../game/result-text';
import { SERVER_URL } from '../../online/config';
import { OnlineGame } from '../../online/online-game';
import { getPlayerKey } from '../../online/player-key';
import { KEYS, store } from '../../storage/storage';
import { ui } from '../../theme/ui';

export default function OnlineRoomScreen() {
  const params = useLocalSearchParams<{ code: string }>();
  const code = parseRoomCode(params.code ?? '');
  const [game, setGame] = useState<OnlineGame | null>(null);

  useEffect(() => {
    if (!code || !SERVER_URL) return router.replace('/online');
    let current = true;
    const server = SERVER_URL;
    getPlayerKey().then((key) => current && setGame(new OnlineGame(server, code, key)));
    return () => {
      current = false;
    };
  }, [code]);

  return game && code ? <Room key={code} game={game} code={code} /> : null;
}

const CLOSED = {
  gone: ['This room has closed', 'Rooms close when an invitation is not answered, or some time after the game ends.'],
  replaced: ['Playing somewhere else', 'This game was opened in another window or on another device.'],
  'not-yours': ['This room is taken', 'It already has two players.'],
} as const;

function Room({ game, code }: { game: OnlineGame; code: string }) {
  const state = useSyncExternalStore(game.subscribe, game.getState, game.getState);
  const { room, snapshot, connection } = state;
  const [flipped, setFlipped] = useState(false);
  const [ask, setAsk] = useState<Confirmation | null>(null);

  useEffect(() => game.start(), [game]);
  useEffect(() => {
    const sub = AppState.addEventListener('change', (s) => s === 'active' && game.wake());
    return () => sub.remove();
  }, [game]);
  useEffect(() => {
    if (state.closed && state.closed !== 'replaced') void store(KEYS.onlineRoom, null);
  }, [state.closed]);

  const toLobby = () => router.replace('/online');

  if (state.closed) {
    const [title, detail] = CLOSED[state.closed];
    const back: [string, () => void] = ['Back to online play', toLobby];
    return (
      <Message
        title={title}
        detail={detail}
        actions={
          state.closed === 'replaced'
            ? [['Play here', () => router.replace({ pathname: '/join/[code]', params: { code } })], back]
            : [back]
        }
      />
    );
  }
  if (!room) return <Message title="Connecting…" busy actions={[['Back to online play', toLobby]]} />;
  if (room.opponent === 'waiting') return <Waiting code={code} game={game} online={connection === 'online'} />;

  const { you } = room;
  const them = otherColor(you);
  const over = snapshot.result.over;
  const side = flipped ? them : you;

  const status = (color: Color) => {
    if (color === you) {
      if (connection !== 'online') return 'Reconnecting…';
      return !over && snapshot.turn === you ? 'Your turn' : undefined;
    }
    if (room.opponent === 'away') return 'Disconnected';
    return !over && snapshot.turn === them ? 'Thinking…' : undefined;
  };

  return (
    <>
      <Stack.Screen options={{ title: room.rated ? 'Rated game' : 'Online game' }} />
      <GameTable
        snapshot={snapshot}
        side={side}
        movable={game.isMyTurn() ? you : null}
        game={{
          destinations: (from) => game.destinations(from),
          needsPromotion: (from, to) => game.needsPromotion(from, to),
          move: (move) => game.move(move),
        }}
        name={(color) => playerName(room, color === you)}
        status={status}
        result={withRating(resultText(snapshot.result, you), room)}
        notice={<Notice game={game} />}
      >
        <ButtonRow>
          <Button grow label="Flip" onPress={() => setFlipped((f) => !f)} />
          {over ? (
            <Button
              grow
              kind="primary"
              label={room.rematch.you ? 'Rematch offered' : room.rematch.opponent ? 'Accept rematch' : 'Rematch'}
              disabled={room.rematch.you || connection !== 'online'}
              onPress={() => {
                setFlipped(false);
                game.rematch();
              }}
            />
          ) : (
            <>
              <Button
                grow
                label={room.drawOffer === 'you' ? 'Draw offered' : 'Offer draw'}
                disabled={room.drawOffered || room.drawOffer !== null || connection !== 'online'}
                onPress={() => game.draw('offer')}
              />
              <Button
                grow
                kind="danger"
                label="Resign"
                disabled={connection !== 'online'}
                onPress={() =>
                  setAsk({
                    title: 'Resign this game?',
                    message: 'Your opponent will win.',
                    action: 'Resign',
                    onConfirm: game.resign,
                  })
                }
              />
            </>
          )}
        </ButtonRow>
      </GameTable>
      <ConfirmDialog ask={ask} onClose={() => setAsk(null)} />
    </>
  );
}

function playerName({ players, rated }: RoomView, isYou: boolean) {
  const card = isYou ? players.you : players.opponent;
  const name = isYou ? 'You' : (card?.name ?? 'Opponent');
  return card && rated ? `${name} (${card.rating})` : name;
}

/** Adds what the game did to your rating, once the server has saved it. */
function withRating(result: { title: string; detail: string } | null, { ratingChange, unrated }: RoomView) {
  if (!result) return null;
  let rating = '';
  if (ratingChange) {
    const { before, after } = ratingChange.you;
    rating = `Rating ${after} (${after >= before ? '+' : ''}${after - before})`;
  } else if (unrated === 'too-short') rating = `Not rated: under ${RATED_MIN_PLIES / 2} moves each`;
  else if (unrated === 'pair-limit') rating = `Not rated: over ${RATED_PAIR_LIMIT} games today with this player`;
  return rating ? { ...result, detail: `${result.detail}. ${rating}` } : result;
}

/** Draw offers, an absent opponent, and rematch offers, in that order of urgency. */
function Notice({ game }: { game: OnlineGame }) {
  const { room, snapshot, claimAt, connection } = useSyncExternalStore(game.subscribe, game.getState, game.getState);
  const left = useCountdown(claimAt);
  if (!room || connection !== 'online') return null;
  const over = snapshot.result.over;
  if (!over && room.drawOffer === 'opponent') {
    return (
      <Banner>
        <Text style={styles.text}>Your opponent offers a draw.</Text>
        <Button label="Accept" onPress={() => game.draw('accept')} />
        <Button label="Decline" onPress={() => game.draw('decline')} />
      </Banner>
    );
  }
  if (!over && left !== null) {
    if (left <= 0) {
      return (
        <Banner>
          <Text style={styles.text}>Your opponent hasn&apos;t come back.</Text>
          <Button label="Claim the win" onPress={game.claimWin} />
        </Banner>
      );
    }
    const clock = `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`;
    return (
      <Banner>
        <Text style={styles.text}>Your opponent lost connection. You can claim the win in {clock}.</Text>
      </Banner>
    );
  }
  if (over && room.rematch.opponent) {
    return (
      <Banner>
        <Text style={styles.text}>Your opponent wants a rematch.</Text>
      </Banner>
    );
  }
  return null;
}

/** Whole seconds until a moment, or null when there is nothing to wait for. */
function useCountdown(at: number | null): number | null {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    if (at === null) return;
    setNow(Date.now());
    const timer = setInterval(() => {
      setNow(Date.now());
      if (Date.now() >= at) clearInterval(timer);
    }, 1000);
    return () => clearInterval(timer);
  }, [at]);
  return at === null ? null : Math.max(0, Math.ceil((at - now) / 1000));
}

function Waiting({ code, game, online }: { code: string; game: OnlineGame; online: boolean }) {
  const [cantShare, setCantShare] = useState(false);
  const share = async () => {
    try {
      await Share.share({ message: `Play chess with me! ${SERVER_URL}/j/${code}\nRoom code: ${code}` });
    } catch {
      setCantShare(true);
    }
  };
  return (
    <Message
      title="Waiting for your friend"
      detail={cantShare ? "Sharing isn't available here. Send your friend the code instead." : 'The game starts as soon as they join.'}
      busy
      actions={[
        ['Share invitation', share],
        [
          'Cancel room',
          () => {
            game.cancel();
            void store(KEYS.onlineRoom, null);
            router.replace('/online');
          },
        ],
      ]}
    >
      <Text style={styles.code} selectable accessibilityLabel={`Room code ${code.split('').join(' ')}`}>{code}</Text>
      {!online && <Text style={styles.text}>Reconnecting…</Text>}
    </Message>
  );
}

const styles = StyleSheet.create({
  text: { color: ui.text, fontSize: 14, flexShrink: 1 },
  code: { color: ui.accent, fontSize: 40, fontWeight: '800', letterSpacing: 6 },
});
