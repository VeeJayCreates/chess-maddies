import { useSettings } from '../storage/SettingsProvider';
import { Board3D } from './Board3D';
import { FlatBoard } from './FlatBoard';
import type { BoardProps } from './use-board-play';

/** The board, tilted or flat, as chosen in settings. */
export function Board(props: BoardProps) {
  const { view } = useSettings();
  return view === '3d' ? <Board3D {...props} /> : <FlatBoard {...props} />;
}
