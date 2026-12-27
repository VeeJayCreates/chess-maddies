import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { KEYS, load, store } from '../storage/storage';

/** What has been learned on this phone. */
export interface Progress {
  lessons: string[];
  puzzles: string[];
}

const NONE: Progress = { lessons: [], puzzles: [] };

export async function readProgress(): Promise<Progress> {
  const saved = await load<Partial<Progress>>(KEYS.learn);
  const list = (v: unknown) => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : []);
  return { lessons: list(saved?.lessons), puzzles: list(saved?.puzzles) };
}

let saving: Promise<void> = Promise.resolve();
/** Saves run one after another, so finishing two things quickly can't lose one. */
export function finish(kind: keyof Progress, id: string): Promise<void> {
  saving = saving.then(async () => {
    const now = await readProgress();
    if (!now[kind].includes(id)) await store(KEYS.learn, { ...now, [kind]: [...now[kind], id] });
  });
  return saving;
}

/** Read again whenever the screen comes back into view. Null until it's known. */
export function useProgress(): Progress | null {
  const [progress, setProgress] = useState<Progress | null>(null);
  useFocusEffect(
    useCallback(() => {
      let current = true;
      void saving.then(readProgress).then((p) => current && setProgress(p), () => current && setProgress(NONE));
      return () => {
        current = false;
      };
    }, []),
  );
  return progress;
}
