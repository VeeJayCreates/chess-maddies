import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import { Button } from '../../components/Button';
import { Message } from '../../components/Message';
import { TrainingTable } from '../../components/TrainingTable';
import { sanSound } from '../../game/sounds';
import { finish, useProgress } from '../../learn/progress';
import { PuzzlePlay } from '../../learn/puzzle-play';
import { puzzlesIn, SETS, type Puzzle } from '../../learn/puzzles';
import { feedback } from '../../sound/feedback';

export default function PuzzleScreen() {
  const { set: id } = useLocalSearchParams<{ set: string }>();
  const set = SETS.find((s) => s.id === id);
  const progress = useProgress();
  const puzzles = useMemo(() => (set ? puzzlesIn(set.id) : []), [set]);
  const [index, setIndex] = useState<number | null>(null);

  // Starts at the first unsolved puzzle, or from the beginning once they're all done.
  useEffect(() => {
    if (progress && index === null) {
      const first = puzzles.findIndex((p) => !progress.puzzles.includes(p.id));
      setIndex(Math.max(0, first));
    }
  }, [progress, index, puzzles]);

  if (!set) return <Message title="Puzzles not found" detail="They may have been renamed." actions={[['All puzzles', () => router.replace('/puzzles')]]} />;
  if (index === null) return <Stack.Screen options={{ title: set.title }} />;
  const puzzle = puzzles[index]!;
  const last = index === puzzles.length - 1;
  return (
    <>
      <Stack.Screen options={{ title: `${set.title}, ${index + 1} of ${puzzles.length}` }} />
      <PuzzleView
        key={puzzle.id}
        puzzle={puzzle}
        task={set.task}
        progress={index / puzzles.length}
        step={1 / puzzles.length}
        nextLabel={last ? 'All puzzles' : 'Next puzzle'}
        onNext={() => (last ? router.dismissTo('/puzzles') : setIndex(index + 1))}
      />
    </>
  );
}

function PuzzleView({ puzzle, task, progress, step, nextLabel, onNext }: {
  puzzle: Puzzle;
  task: string;
  progress: number;
  step: number;
  nextLabel: string;
  onNext(): void;
}) {
  const play = useMemo(() => new PuzzlePlay(puzzle), [puzzle]);
  const { position, you, status, hint, hintSquare, arrow, move } = useSyncExternalStore(play.subscribe, play.getState, play.getState);
  const side = you === 'w' ? 'White' : 'Black';
  const solved = status === 'solved';

  useEffect(() => {
    play.open();
    return play.close;
  }, [play]);
  useEffect(() => {
    // The full checkmate sound would wear thin forty times over.
    if (move) feedback(solved ? 'promote' : sanSound(move.san));
  }, [move, solved]);
  useEffect(() => {
    if (status === 'wrong') feedback('illegal');
    if (status === 'solved') void finish('puzzles', puzzle.id);
  }, [status, puzzle]);

  const [heading, text] =
    status === 'solved' ? ['Solved', move?.san.endsWith('#') ? 'Checkmate!' : 'That wins material, whatever the reply.']
    : status === 'wrong' ? ['Not that one', hint === 2 ? 'Follow the green arrow.' : hint === 1 ? 'Move the piece with the star.' : "There's something better. Look for checks and captures first."]
    : status === 'right' || status === 'replying' ? ['Good move', 'Now find the next one.']
    : [`${side} to move`, task];

  return (
    <TrainingTable
      side={you}
      snapshot={position}
      movable={solved || status === 'replying' ? null : you}
      destinations={play.destinations}
      needsPromotion={play.needsPromotion}
      onMove={play.move}
      stars={hint === 1 && hintSquare ? [hintSquare] : undefined}
      arrows={arrow ? [arrow] : undefined}
      progress={progress + (solved ? step : 0)}
      heading={heading!}
      text={hint === 1 && status !== 'wrong' && !solved ? 'Move the piece with the star.' : text!}
      tone={solved || status === 'right' || status === 'replying' ? 'good' : status === 'wrong' ? 'bad' : 'plain'}
    >
      {solved ? (
        <Button grow kind="primary" label={nextLabel} onPress={onNext} />
      ) : (
        <>
          <Button grow label={hint === 0 ? 'Hint' : 'Show move'} icon="hint" disabled={hint === 2 || status === 'replying'} onPress={play.showHint} />
          <Button grow label="Skip" onPress={onNext} />
        </>
      )}
    </TrainingTable>
  );
}
