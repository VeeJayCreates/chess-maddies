import { miniLevelById, type MiniLevel } from '@chess/mini';
import { router } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { ComputerPlay } from '../../components/ComputerPlay';
import { MiniEngine } from '../../engine/mini-engine';
import { ComputerGame, type SavedComputerGame } from '../../game/computer-game';
import { MINI_RULES } from '../../game/rules';
import { KEYS, load } from '../../storage/storage';

const SIZE = { files: 5, ranks: 5 };

export default function MiniGameScreen() {
  const [game, setGame] = useState<ComputerGame<MiniLevel> | null>(null);
  const engine = useMemo(() => new MiniEngine(), []);

  useEffect(() => {
    load<SavedComputerGame>(KEYS.miniGame).then((saved) => {
      const restored = saved && ComputerGame.restore(MINI_RULES, saved);
      if (restored) setGame(restored);
      else router.replace('/mini');
    });
  }, []);

  if (!game) return null;
  return (
    <ComputerPlay
      game={game}
      engine={engine}
      level={miniLevelById(game.levelId)}
      opponent="Computer"
      mode="mini"
      storageKey={KEYS.miniGame}
      size={SIZE}
    />
  );
}
