import { router } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { Button } from '../components/Button';
import { Message } from '../components/Message';
import { TrainingTable } from '../components/TrainingTable';
import { EngineProvider, useEngine } from '../engine/EngineProvider';
import { SearchCancelled } from '../engine/uci-engine';
import { sanSound } from '../game/sounds';
import type { ReviewRequest } from '../learn/open-review';
import { replay, review, tally, type Replay, type ReviewedMove } from '../learn/review';
import { feedback } from '../sound/feedback';
import { KEYS, load } from '../storage/storage';

const back = () => (router.canGoBack() ? router.back() : router.replace('/'));

export default function ReviewScreen() {
  const [request, setRequest] = useState<ReviewRequest | null | undefined>();
  useEffect(() => {
    void load<ReviewRequest>(KEYS.review).then(setRequest);
  }, []);
  const game = useMemo(() => (request?.game && Array.isArray(request.game.moves) ? replay(request.game) : null), [request]);

  if (request === undefined) return null;
  if (!request || !game || game.moves.length === 0) {
    return <Message title="Nothing to review" detail="Finish a game, then tap Review." actions={[['Back', back]]} />;
  }
  return (
    <EngineProvider>
      <Review game={game} startFen={request.game.startFen} you={request.you} />
    </EngineProvider>
  );
}

const TITLE = { blunder: 'Blunder', mistake: 'Mistake', inaccuracy: 'Could be better' } as const;

function Review({ game, startFen, you }: { game: Replay; startFen: string; you: ReviewRequest['you'] }) {
  const engine = useEngine();
  const [progress, setProgress] = useState(0);
  const [reviewed, setReviewed] = useState<ReviewedMove[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  /** How many moves have been played on the board. */
  const [at, setAt] = useState(0);

  useEffect(() => {
    let current = true;
    setFailed(false);
    review(game, startFen, engine, (done, total) => current && setProgress(done / total)).then(
      (moves) => current && setReviewed(moves),
      (e) => {
        if (!current || e instanceof SearchCancelled) return;
        console.warn('Review failed:', e);
        setFailed(true);
      },
    );
    return () => {
      current = false;
      engine.cancel();
    };
  }, [game, startFen, engine, attempt]);

  if (failed) {
    return <Message title="The review stopped" detail="The chess engine didn't answer." actions={[['Try again', () => setAttempt((n) => n + 1)], ['Back', back]]} />;
  }
  const board = {
    side: you ?? 'w', movable: null, destinations: () => [], needsPromotion: () => false, onMove: () => false,
  } as const;
  if (!reviewed) {
    return (
      <TrainingTable {...board} snapshot={game.positions.at(-1)!} progress={progress} heading="Checking every move" text={`Stockfish is looking through your game. ${Math.round(progress * 100)}% done.`}>
        <Button grow label="Cancel" onPress={back} />
      </TrainingTable>
    );
  }

  const mine = reviewed.filter((m) => you === null || m.move.color === you);
  const wrong = (i: number) => reviewed[i]!.verdict !== null && (you === null || reviewed[i]!.move.color === you);
  const nextWrong = reviewed.findIndex((_, i) => i >= at && wrong(i));
  const go = (to: number) => {
    setAt(to);
    if (to > 0) feedback(sanSound(game.moves[to - 1]!.san));
  };

  const shown = at > 0 ? reviewed[at - 1]! : null;
  const flagged = shown !== null && wrong(at - 1);
  const number = shown && `${Math.ceil(at / 2)}${shown.move.color === 'w' ? '.' : '…'} ${shown.move.san}`;
  const count = tally(mine);
  const last = at === reviewed.length;

  const heading = !shown ? (count ? 'Your review is ready' : 'Well played') : flagged ? `${number}: ${TITLE[shown.verdict!].toLowerCase()}` : number!;
  const text = !shown
    ? `${count ? `${you ? 'You made' : 'Between you:'} ${count}.` : 'No serious mistakes.'} Step through the game${count ? ', or jump to each one' : ''}.`
    : flagged
      ? `${shown.note}${shown.better ? ` Better was ${shown.better.san}, the green arrow.` : ''}`
      : last ? 'That was the last move.' : nextWrong < 0 ? 'Nothing else to point out from here.' : 'Nothing to point out here.';

  return (
    <TrainingTable
      {...board}
      // A mistake is shown as it was about to be made, with both moves drawn.
      snapshot={game.positions[flagged ? at - 1 : at]!}
      arrows={flagged ? [
        { from: shown.move.from, to: shown.move.to, tone: 'bad' },
        ...(shown.better ? [{ from: shown.better.from, to: shown.better.to }] : []),
      ] : undefined}
      progress={at / reviewed.length}
      heading={heading}
      text={text}
      tone={flagged ? 'bad' : !shown && !count ? 'good' : 'plain'}
    >
      <Button label="‹" accessibilityLabel="Previous move" disabled={at === 0} onPress={() => go(at - 1)} />
      <Button label="›" accessibilityLabel="Next move" disabled={last} onPress={() => go(at + 1)} />
      {nextWrong >= 0 ? (
        <Button grow kind="primary" label={at === 0 ? 'First mistake' : 'Next mistake'} onPress={() => go(nextWrong + 1)} />
      ) : (
        <Button grow kind="primary" label="Done" onPress={back} />
      )}
    </TrainingTable>
  );
}
