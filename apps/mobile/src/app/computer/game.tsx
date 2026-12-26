import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { ComputerPlay } from '../../components/ComputerPlay';
import { EngineProvider, useEngine } from '../../engine/EngineProvider';
import { levelById, type EngineLevel } from '../../engine/levels';
import { ComputerGame, type SavedComputerGame } from '../../game/computer-game';
import { STANDARD_RULES } from '../../game/rules';
import { KEYS, load } from '../../storage/storage';

export default function ComputerGameScreen() {
  const [game, setGame] = useState<ComputerGame<EngineLevel> | null>(null);

  useEffect(() => {
    load<SavedComputerGame>(KEYS.computerGame).then((saved) => {
      const restored = saved && ComputerGame.restore(STANDARD_RULES, saved);
      if (restored) setGame(restored);
      else router.replace('/computer');
    });
  }, []);

  if (!game) return null;
  return (
    <EngineProvider>
      <AgainstStockfish game={game} />
    </EngineProvider>
  );
}

function AgainstStockfish({ game }: { game: ComputerGame<EngineLevel> }) {
  const engine = useEngine();
  return (
    <ComputerPlay
      game={game}
      engine={engine}
      level={levelById(game.levelId)}
      opponent="Stockfish"
      mode="standard"
      storageKey={KEYS.computerGame}
    />
  );
}
