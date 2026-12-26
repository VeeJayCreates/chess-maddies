import type { SideChoice } from '@chess/core';
import { View } from 'react-native';
import { useSettings } from '../storage/SettingsProvider';
import { PieceArt } from './PieceArt';

/** The king of the chosen side, or both for a random one. */
export function SidePicture({ side }: { side: SideChoice }) {
  const { pieceTheme } = useSettings();
  return (
    <View style={{ flexDirection: 'row', height: 62 }}>
      {side !== 'b' && <PieceArt color="w" type="k" size={62} theme={pieceTheme.id} />}
      {side !== 'w' && (
        <View style={side === 'random' && { marginLeft: -14 }}>
          <PieceArt color="b" type="k" size={62} theme={pieceTheme.id} />
        </View>
      )}
    </View>
  );
}
