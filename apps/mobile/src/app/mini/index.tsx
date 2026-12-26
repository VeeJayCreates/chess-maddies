import { MINI_LEVELS } from '@chess/mini';
import { router } from 'expo-router';
import { ComputerSetup } from '../../components/ComputerSetup';
import { Text } from '../../components/Text';
import { ComputerGame } from '../../game/computer-game';
import { MINI_RULES } from '../../game/rules';
import { KEYS, store } from '../../storage/storage';
import { ui } from '../../theme/ui';

export default function MiniSetup() {
  return (
    <ComputerSetup
      levels={MINI_LEVELS}
      mode="mini" defaultLevel={1}
      onStart={async (color, level) => {
        await store(KEYS.miniGame, new ComputerGame(MINI_RULES, color, level).save());
        router.replace('/mini/game');
      }}
    >
      <Text style={{ color: ui.muted, fontSize: 15, lineHeight: 22 }}>
        A quicker game on a 5 by 5 board. Pieces move as usual, but pawns always move one square and there is no castling.
      </Text>
    </ComputerSetup>
  );
}
