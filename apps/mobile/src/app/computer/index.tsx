import { router } from 'expo-router';
import { ComputerSetup } from '../../components/ComputerSetup';
import { DEFAULT_LEVEL, LEVELS } from '../../engine/levels';
import { ComputerGame } from '../../game/computer-game';
import { STANDARD_RULES } from '../../game/rules';
import { KEYS, store } from '../../storage/storage';

export default function StandardSetup() {
  return (
    <ComputerSetup
      levels={LEVELS}
      mode="standard" defaultLevel={DEFAULT_LEVEL}
      onStart={async (color, level) => {
        await store(KEYS.computerGame, new ComputerGame(STANDARD_RULES, color, level).save());
        router.replace('/computer/game');
      }}
    />
  );
}
