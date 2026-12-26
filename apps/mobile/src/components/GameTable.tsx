import { otherColor, type Color, type GameSnapshot, type MoveInput } from '@chess/core';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Animated, Platform, StyleSheet, View } from 'react-native';
import { useGameSounds } from '../sound/use-game-sounds';
import { useSettings } from '../storage/SettingsProvider';
import { font, radius, space, ui } from '../theme/ui';
import { Board } from './Board';
import { boardAspect } from './Board3D';
import type { BoardSize } from './board-geometry';
import { MOVES_HEIGHT, MoveList } from './MoveList';
import { PieceArt } from './PieceArt';
import { PlayerBar } from './PlayerBar';
import { Screen } from './Screen';
import { Text } from './Text';

interface Props {
  snapshot: GameSnapshot;
  /** The colour at the bottom of the screen. */
  side: Color;
  /** Whose phone this is, or null when both players share it. */
  player: Color | null;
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
  /** The button that starts another game, shown with the result. */
  again?: ReactNode;
  /** Extra <Banner>s, shown under the players. */
  notice?: ReactNode;
  size?: BoardSize;
  /** The <ToolButton>s below the game. */
  children: ReactNode;
}

const BAR = 56;
const DOCK = 56;
/** The result has to fit on the smallest phones too. */
const EXTRA = 8;

/** The layout every game mode shares: players, board, result, moves, then the mode's buttons. */
export function GameTable(props: Props) {
  const { snapshot, side, result, notice, size } = props;
  const { view, boardTheme, pieceTheme } = useSettings();
  const [area, setArea] = useState<{ width: number; height: number } | null>(null);
  useGameSounds(snapshot, props.player);

  // The biggest board that still leaves room for everything around it.
  const aspect = view === '3d' ? boardAspect(size) : 1;
  const rest = 2 * BAR + MOVES_HEIGHT + DOCK + 5 * space.s + EXTRA;
  const boardWidth = area ? Math.max(200, Math.min(area.width - (view === '3d' ? 4 : space.s * 2), (area.height - rest) / aspect, 700)) : 0;
  const column = area ? Math.min(area.width - space.m * 2, Math.max(boardWidth, 420)) : 0;

  const bar = (color: Color) => {
    const inCheck = snapshot.checkSquare !== null && snapshot.turn === color && !snapshot.result.over;
    const status = inCheck ? 'Check' : props.status(color);
    return (
      <View style={{ width: column }}>
        <PlayerBar
          name={props.name(color)}
          color={color}
          snapshot={snapshot}
          pieceTheme={pieceTheme}
          alert={inCheck}
          {...(status ? { status } : {})}
        />
      </View>
    );
  };

  return (
    <Screen>
      <View style={styles.area} onLayout={(e) => setArea(e.nativeEvent.layout)}>
        {area && (
          <>
            <View style={styles.play}>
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
                {...(size ? { size } : {})}
              />
              {bar(side)}
            </View>
            <View style={[styles.below, { width: column }]}>
              {notice}
              {/* The result is taller than the moves it covers, and grows upwards so the board stays put. */}
              <View style={{ height: MOVES_HEIGHT }}>
                {result ? (
                  <Result {...result} snapshot={snapshot} theme={pieceTheme.id}>{props.again}</Result>
                ) : (
                  <MoveList moves={snapshot.moves} />
                )}
              </View>
              <View style={styles.dock}>{props.children}</View>
            </View>
          </>
        )}
      </View>
    </Screen>
  );
}

/** How the game ended, with the winning king. */
function Result({ title, detail, snapshot, theme, children }: { title: string; detail: string; snapshot: GameSnapshot; theme: string; children: ReactNode }) {
  const show = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.spring(show, { toValue: 1, delay: 300, speed: 9, bounciness: 9, useNativeDriver: Platform.OS !== 'web' }).start();
  }, [show]);
  const winner = snapshot.result.over ? snapshot.result.winner : null;
  return (
    <Animated.View
      accessibilityLiveRegion="polite"
      style={[
        styles.result,
        { opacity: show, transform: [{ translateY: show.interpolate({ inputRange: [0, 1], outputRange: [40, 0] }) }] },
      ]}
    >
      <View style={styles.kings}>
        {(winner ? [winner] : (['w', 'b'] as const)).map((c, i) => (
          <View key={c} style={{ marginLeft: i ? -22 : 0 }}>
            <PieceArt color={c} type="k" size={winner ? 68 : 56} theme={theme} />
          </View>
        ))}
      </View>
      <View style={{ flex: 1 }}>
        <Text style={styles.title} maxFontSizeMultiplier={1.2}>{title}</Text>
        <Text style={styles.detail}>{detail}</Text>
      </View>
      {children}
    </Animated.View>
  );
}

export function Banner({ children }: { children: ReactNode }) {
  return (
    <View style={styles.banner} accessibilityLiveRegion="polite">
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  area: { flex: 1, alignItems: 'center', paddingBottom: space.xs },
  play: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: space.s },
  below: { gap: space.s, marginTop: space.s },
  banner: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: space.s, padding: space.m, borderRadius: radius.s, backgroundColor: ui.raised, borderWidth: 1, borderColor: ui.shine },
  dock: { height: DOCK, flexDirection: 'row', borderRadius: radius.m, backgroundColor: ui.surface, borderWidth: 1, borderColor: ui.shine, paddingHorizontal: space.xs },
  result: { position: 'absolute', left: 0, right: 0, bottom: 0, flexDirection: 'row', alignItems: 'center', gap: space.s, minHeight: 68, paddingLeft: space.s, paddingRight: space.m, borderRadius: radius.m, backgroundColor: '#2B4136', borderWidth: 1, borderColor: 'rgba(231,188,108,0.6)' },
  kings: { flexDirection: 'row', alignItems: 'flex-end', marginTop: -8 },
  title: { color: ui.accentLight, fontSize: 25, lineHeight: 30, fontFamily: font.display },
  detail: { fontSize: 14, lineHeight: 19 },
});
