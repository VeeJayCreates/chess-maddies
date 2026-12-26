import { otherColor, type Color, type GameSnapshot, type MoveInput } from '@chess/core';
import { useState, type ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useSettings } from '../storage/SettingsProvider';
import { radius, space, ui } from '../theme/ui';
import { Board } from './Board';
import type { BoardSize } from './board-geometry';
import { MoveList } from './MoveList';
import { PlayerBar } from './PlayerBar';

interface Props {
  snapshot: GameSnapshot;
  /** The colour at the bottom of the screen. */
  side: Color;
  movable: Color | null;
  game: {
    destinations(from: string): string[];
    needsPromotion(from: string, to: string): boolean;
    move(move: MoveInput): boolean;
  };
  name(color: Color): string;
  /** Text beside the name. "Check" takes its place when that king is attacked. */
  status(color: Color): string | undefined;
  result: { title: string; detail: string } | null;
  /** Extra <Banner>s, shown under the players. */
  notice?: ReactNode;
  size?: BoardSize;
  /** How many rows of buttons are passed as children, so the board leaves room for them. */
  rows?: number;
  children: ReactNode;
}

const BAR = 44;
const ONE_LINE_OF_MOVES = 44;
const BUTTONS = 48;

/** The biggest board that still leaves room for the player bars, buttons and a line of moves. */
function fitBoard(width: number, height: number, rows: number) {
  const gaps = (4 + rows) * space.s;
  const rest = 2 * BAR + ONE_LINE_OF_MOVES + rows * BUTTONS + gaps;
  return Math.max(200, Math.min(width - space.s * 2, height - rest, 640));
}

/** The layout every game mode shares: players, board, result, moves, then the mode's buttons. */
export function GameTable(props: Props) {
  const { snapshot, side, result, notice, rows = 1 } = props;
  const { boardTheme, pieceTheme } = useSettings();
  const [area, setArea] = useState<{ width: number; height: number } | null>(null);
  const boardWidth = area ? fitBoard(area.width, area.height, rows) : 0;

  const bar = (color: Color) => {
    const inCheck = snapshot.checkSquare !== null && snapshot.turn === color && !snapshot.result.over;
    const status = inCheck ? 'Check' : props.status(color);
    return (
      <PlayerBar
        name={props.name(color)}
        color={color}
        snapshot={snapshot}
        pieceTheme={pieceTheme}
        {...(status ? { status } : {})}
      />
    );
  };

  return (
    <SafeAreaView style={styles.page} edges={['bottom', 'left', 'right']}>
      <View style={styles.area} onLayout={(e) => setArea(e.nativeEvent.layout)}>
        {area && (
          <View style={[styles.column, { width: Math.max(boardWidth, Math.min(area.width - space.s * 2, 420)) }]}>
            {bar(otherColor(side))}
            <Board
              width={boardWidth}
              snapshot={snapshot}
              side={side}
              movable={props.movable}
              destinations={props.game.destinations}
              needsPromotion={props.game.needsPromotion}
              onMove={props.game.move}
              boardTheme={boardTheme}
              pieceTheme={pieceTheme}
              {...(props.size ? { size: props.size } : {})}
            />
            {bar(side)}
            {result && (
              <Banner>
                <Text style={styles.title}>{result.title}</Text>
                <Text style={styles.detail}>{result.detail}</Text>
              </Banner>
            )}
            {notice}
            <MoveList moves={snapshot.moves} />
            {props.children}
          </View>
        )}
      </View>
    </SafeAreaView>
  );
}

export function Banner({ children }: { children: ReactNode }) {
  return (
    <View style={styles.banner} accessibilityLiveRegion="polite">
      {children}
    </View>
  );
}

export function ButtonRow({ children }: { children: ReactNode }) {
  return <View style={styles.row}>{children}</View>;
}

const styles = StyleSheet.create({
  page: { flex: 1 },
  area: { flex: 1, alignItems: 'center' },
  column: { flex: 1, gap: space.s, paddingBottom: space.s },
  banner: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: space.s, padding: space.m, borderRadius: radius.s, backgroundColor: ui.raised },
  title: { color: ui.accent, fontSize: 17, fontWeight: '800' },
  detail: { color: ui.text, fontSize: 14, flexShrink: 1 },
  row: { flexDirection: 'row', gap: space.xs },
});
