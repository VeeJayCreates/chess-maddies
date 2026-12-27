import type { Color, PromotionPiece } from '@chess/core';
import { memo, useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Easing, PanResponder, Platform, StyleSheet, View } from 'react-native';
import type { TrackedPiece } from '../game/track-pieces';
import type { PieceTheme } from '../theme/board-themes';
import { font } from '../theme/ui';
import { cellToSquare, squareToCell, type BoardSize } from './board-geometry';
import { BoardArrows, BoardStars, PieceStars } from './BoardNotes';
import { MateEffect, useFall } from './Mate';
import { PieceIcon } from './PieceIcon';
import { PromotionPicker } from './PromotionPicker';
import { Text } from './Text';
import { squareLabel, useBoardPlay, type BoardProps } from './use-board-play';

const STANDARD: BoardSize = { files: 8, ranks: 8 };
const SLIDE_MS = 170;
const DRAG_START = 6;

/** The board seen from straight above. */
export function FlatBoard(props: BoardProps) {
  const { snapshot, side, movable, boardTheme, pieceTheme, size = STANDARD } = props;
  const cell = Math.floor(props.width / size.files);
  const width = cell * size.files;
  const height = cell * size.ranks;

  const {
    selected, setSelected, promoting, setPromoting, dragging, setDragging, hover, setHover,
    dropped, pieces, targets, own, attempt, tap,
  } = useBoardPlay(props);
  const drag = useRef(new Animated.ValueXY()).current;

  // The gesture handlers are created once, so they reach current values through a ref.
  const latest = useRef({ tap, attempt, own, cell, side, size, selected });
  latest.current = { tap, attempt, own, cell, side, size, selected };

  const pan = useMemo(() => {
    let start: { square: string; x: number; y: number; before: string | null; own: boolean } | null = null;
    let moved = false;
    const at = (x: number, y: number) => {
      const l = latest.current;
      return cellToSquare(Math.floor(x / l.cell), Math.floor(y / l.cell), l.side, l.size);
    };
    const reset = () => {
      start = null;
      setDragging(null);
      setHover(null);
    };
    return PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onPanResponderTerminationRequest: () => false,
      onPanResponderGrant: (e) => {
        const { locationX: x, locationY: y } = e.nativeEvent;
        const square = at(x, y);
        moved = false;
        if (!square) return;
        const l = latest.current;
        start = { square, x, y, before: l.selected, own: l.own(square) };
      },
      onPanResponderMove: (_e, g) => {
        if (!start?.own) return;
        if (!moved && Math.hypot(g.dx, g.dy) < DRAG_START) return;
        if (!moved) {
          moved = true;
          setSelected(start.square);
          setDragging(start.square);
        }
        drag.setValue({ x: g.dx, y: g.dy });
        setHover(at(start.x + g.dx, start.y + g.dy));
      },
      onPanResponderRelease: (_e, g) => {
        const s = start;
        if (!s) return;
        const l = latest.current;
        if (moved) {
          const to = at(s.x + g.dx, s.y + g.dy);
          if (to && to !== s.square) l.attempt(s.square, to, true);
        } else l.tap(s.square, s.before);
        reset();
      },
      onPanResponderTerminate: reset,
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [drag]);

  const spot = (square: string) => {
    const { col, row } = squareToCell(square, side, size);
    return { x: (col + 0.5) * cell, y: (row + 0.5) * cell, cell };
  };
  const starred = (props.stars ?? []).filter((s) => snapshot.pieces[s]);
  const openStars = (props.stars ?? []).filter((s) => !snapshot.pieces[s]);
  const squares: string[] = [];
  for (let row = 0; row < size.ranks; row++) {
    for (let col = 0; col < size.files; col++) squares.push(cellToSquare(col, row, side, size)!);
  }

  return (
    <View style={{ width, height, borderRadius: 10, overflow: 'hidden', alignSelf: 'center' }}>
      <View style={styles.grid}>
        {squares.map((square, i) => {
          const col = i % size.files;
          const row = Math.floor(i / size.files);
          const isLight = (square.charCodeAt(0) - 97 + Number(square.slice(1))) % 2 === 0;
          const piece = snapshot.pieces[square];
          const isTarget = targets.has(square);
          const isMarked =
            square === selected ||
            square === snapshot.lastMove?.from ||
            square === snapshot.lastMove?.to;
          const coord = isLight ? boardTheme.dark : boardTheme.light;
          return (
            <View
              key={square}
              testID={`square-${square}`}
              accessible
              accessibilityRole="button"
              accessibilityLabel={squareLabel(square, piece, isTarget, square === snapshot.checkSquare, props.stars?.includes(square))}
              accessibilityState={{ selected: square === selected }}
              accessibilityActions={[{ name: 'activate' }]}
              onAccessibilityAction={() => tap(square, selected)}
              style={{ width: cell, height: cell, backgroundColor: isLight ? boardTheme.light : boardTheme.dark }}
            >
              {isMarked && <View style={[StyleSheet.absoluteFill, { backgroundColor: boardTheme.highlight }]} />}
              {starred.includes(square) && <View style={[StyleSheet.absoluteFill, styles.starred]} />}
              {square === snapshot.checkSquare && <View style={[StyleSheet.absoluteFill, styles.check]} />}
              {hover === square && isTarget && (
                <View style={[StyleSheet.absoluteFill, { borderWidth: 3, borderColor: '#fff' }]} />
              )}
              {col === 0 && <Text style={[styles.rank, { color: coord }]}>{square.slice(1)}</Text>}
              {row === size.ranks - 1 && <Text style={[styles.file, { color: coord }]}>{square[0]}</Text>}
            </View>
          );
        })}
      </View>

      {openStars.length > 0 && <BoardStars width={width} height={height} spot={spot} stars={openStars} />}

      {pieces.map((p) => (
        <MovingPiece
          key={p.id}
          piece={p}
          cell={cell}
          side={side}
          size={size}
          theme={pieceTheme}
          drag={dragging === p.square ? drag : null}
          dropped={dropped}
          fallen={props.mated?.square === p.square}
        />
      ))}

      <View style={StyleSheet.absoluteFill} pointerEvents="none">
        {[...targets].map((square) => {
          const { col, row } = squareToCell(square, side, size);
          const capture = snapshot.pieces[square] !== undefined;
          const d = capture ? cell * 0.94 : cell * 0.3;
          return (
            <View
              key={square}
              style={{
                position: 'absolute',
                left: col * cell + (cell - d) / 2,
                top: row * cell + (cell - d) / 2,
                width: d,
                height: d,
                borderRadius: d / 2,
                ...(capture
                  ? { borderWidth: cell * 0.09, borderColor: boardTheme.hint }
                  : { backgroundColor: boardTheme.hint }),
              }}
            />
          );
        })}
      </View>

      {starred.length > 0 && (
        <View style={[StyleSheet.absoluteFill, { zIndex: 4 }]} pointerEvents="none">
          <PieceStars
            width={width}
            height={height}
            stars={starred.map((square) => {
              const { x, y } = spot(square);
              return { square, x: x + cell * 0.33, y: y - cell * 0.33, size: cell * 0.3 };
            })}
          />
        </View>
      )}
      {props.arrows && <BoardArrows width={width} height={height} spot={spot} arrows={props.arrows} />}

      {props.mated && (
        <MateEffect
          at={spot(props.mated.square)}
          size={cell}
          won={props.mated.won}
        />
      )}

      <View
        testID="board-touch"
        style={StyleSheet.absoluteFill}
        importantForAccessibility="no"
        accessibilityElementsHidden
        {...pan.panHandlers}
      />

      {promoting && (
        <PromotionPicker
          color={snapshot.pieces[promoting.from]?.color ?? 'w'}
          cell={cell}
          theme={pieceTheme}
          onPick={(promotion: PromotionPiece | null) => {
            const move = promoting;
            setPromoting(null);
            if (promotion) props.onMove({ ...move, promotion });
            else setSelected(null);
          }}
        />
      )}
    </View>
  );
}

interface MovingPieceProps {
  piece: TrackedPiece;
  cell: number;
  side: Color;
  size: BoardSize;
  theme: PieceTheme;
  drag: Animated.ValueXY | null;
  dropped: React.RefObject<string | null>;
  fallen: boolean;
}

const MovingPiece = memo(function MovingPiece({ piece, cell, side, size, theme, drag, dropped, fallen }: MovingPieceProps) {
  const fall = useFall(fallen);
  const { col, row } = squareToCell(piece.square, side, size);
  const x = col * cell;
  const y = row * cell;
  const position = useRef(new Animated.ValueXY({ x, y })).current;
  const last = useRef({ square: piece.square, side, cell });
  const [sliding, setSliding] = useState(false);

  useEffect(() => {
    const before = last.current;
    last.current = { square: piece.square, side, cell };
    const onlyMoved = before.square !== piece.square && before.side === side && before.cell === cell;
    if (!onlyMoved || dropped.current === piece.square) {
      if (onlyMoved) dropped.current = null;
      position.setValue({ x, y });
      return;
    }
    setSliding(true);
    const slide = Animated.timing(position, {
      toValue: { x, y },
      duration: SLIDE_MS,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: Platform.OS !== 'web',
    });
    slide.start(() => setSliding(false));
    return () => slide.stop();
  }, [piece.square, side, cell, x, y, position, dropped]);

  return (
    <Animated.View
      pointerEvents="none"
      style={{
        position: 'absolute',
        left: 0,
        top: 0,
        width: cell,
        height: cell,
        zIndex: drag ? 3 : sliding ? 2 : 1,
        transform: [{ translateX: position.x }, { translateY: position.y }],
      }}
    >
      {/* Kept apart from the slide: one is driven natively, the other follows the finger. */}
      <Animated.View
        style={{
          transform: drag ? [{ translateX: drag.x }, { translateY: drag.y }, { scale: 1.25 }] : [],
        }}
      >
        <Animated.View style={{ transform: [{ rotate: fall.interpolate({ inputRange: [-1, 1], outputRange: ['-90deg', '90deg'] }) }] }}>
          <PieceIcon color={piece.color} type={piece.type} size={cell} theme={theme} />
        </Animated.View>
      </Animated.View>
    </Animated.View>
  );
});

const styles = StyleSheet.create({
  grid: { flexDirection: 'row', flexWrap: 'wrap' },
  starred: { backgroundColor: 'rgba(255,210,74,0.75)', borderWidth: 2, borderColor: '#FFF0B8' },
  check: { backgroundColor: 'rgba(222,58,44,0.72)' },
  rank: { position: 'absolute', left: 2, top: 1, fontSize: 10, fontFamily: font.bold },
  file: { position: 'absolute', right: 3, bottom: 1, fontSize: 10, fontFamily: font.bold },
});
