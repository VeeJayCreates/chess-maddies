import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useSyncExternalStore } from 'react';
import { Button } from '../../components/Button';
import { Message } from '../../components/Message';
import { TrainingTable } from '../../components/TrainingTable';
import { sanSound } from '../../game/sounds';
import { LessonPlay } from '../../learn/lesson-play';
import { LESSONS, type Lesson } from '../../learn/lessons';
import { finish } from '../../learn/progress';
import { feedback } from '../../sound/feedback';

export default function LessonScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const lesson = LESSONS.find((l) => l.id === id);
  if (!lesson) return <Message title="Lesson not found" detail="It may have been renamed." actions={[['All lessons', () => router.replace('/learn')]]} />;
  // Starts afresh when moving on to the next lesson.
  return <LessonView key={lesson.id} lesson={lesson} />;
}

function LessonView({ lesson }: { lesson: Lesson }) {
  const play = useMemo(() => new LessonPlay(lesson.steps), [lesson]);
  const { index, step, position, stars, status, message, move } = useSyncExternalStore(play.subscribe, play.getState, play.getState);
  const last = index === lesson.steps.length - 1;
  const following = LESSONS[LESSONS.indexOf(lesson) + 1];
  const mate = move?.san.endsWith('#') && position.checkSquare ? { square: position.checkSquare, won: true } : null;

  useEffect(() => {
    if (move) feedback(sanSound(move.san));
  }, [move]);
  useEffect(() => {
    if (status === 'wrong') feedback('illegal');
    if (status === 'done' && last) void finish('lessons', lesson.id);
  }, [status, last, lesson]);

  const onward = () => {
    if (play.next()) return;
    feedback('promote');
    if (following) router.replace(`/learn/${following.id}`);
    else router.replace('/computer');
  };

  return (
    <>
      <Stack.Screen options={{ title: lesson.title }} />
      <TrainingTable
        side="w"
        snapshot={position}
        movable={status === 'done' ? null : 'w'}
        destinations={play.destinations}
        needsPromotion={play.needsPromotion}
        onMove={play.move}
        stars={stars}
        arrows={step.kind === 'read' ? step.arrows : undefined}
        mated={mate}
        progress={(index + (status === 'done' ? 1 : 0)) / lesson.steps.length}
        heading={status === 'wrong' ? 'Not quite' : step.kind === 'read' ? lesson.title : status === 'done' ? 'Well done' : 'Your move'}
        text={message}
        tone={status === 'wrong' ? 'bad' : status === 'done' && step.kind !== 'read' ? 'good' : 'plain'}
      >
        {step.kind !== 'read' && status !== 'todo' && <Button grow label="Again" icon="restart" onPress={play.restart} />}
        {status === 'done' && (
          <Button grow kind="primary" label={!last ? 'Next' : following ? 'Next lesson' : 'Play a game'} onPress={onward} />
        )}
      </TrainingTable>
    </>
  );
}
