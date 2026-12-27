import type { Color, PromotionPiece } from '@chess/core';
import { memo, useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Easing, Image, PanResponder, Platform, StyleSheet, View } from 'react-native';
import Svg, { Defs, Ellipse, Polygon, RadialGradient, Stop } from 'react-native-svg';
import layout from '../../assets/3d/layout.json';
import type { TrackedPiece } from '../game/track-pieces';
import { feedback } from '../sound/feedback';
import { BOARD_ART, PIECE_ART, SHADOW_ART } from '../theme/art';
import type { PieceTheme } from '../theme/board-themes';
import { font } from '../theme/ui';
import { cellToSquare, squareToCell, type BoardSize } from './board-geometry';
import { AIM, makeProjection, nearestTarget, squareSpot, type Projection, type Target } from './board3d-geometry';
import { BoardArrows, BoardStars, PieceStars } from './BoardNotes';
import { MateEffect, useFall } from './Mate';
import { PromotionPicker } from './PromotionPicker';
import { Text } from './Text';
import { squareLabel, useBoardPlay, type BoardProps } from './use-board-play';

const STANDARD: BoardSize = { files: 8, ranks: 8 };
const { sprite: SPRITE, shadow: SHADOW } = layout;
const SLIDE_MS = 230;
const DRAG_START = 6;
/** Room above the board for tall pieces on the far row, in squares. */
const HEADROOM = 0.34;
/** How high a piece is held while it's being dragged, in squares. */
const HELD = 0.42;
/** Moving pieces skim just above the others, whatever row they're in. */
const ABOVE_ALL = 50;
const native = Platform.OS !== 'web';

type BoardLayout = { aspect: number; corners: number[][] };
const layoutFor = (size: BoardSize): BoardLayout => (layout.boards as Record<string, BoardLayout>)[size.files]!;

/** How tall the tilted board is for each point of width. */
export const boardAspect = (size: BoardSize = STANDARD) => layoutFor(size).aspect + HEADROOM / (size.files + 1);

/** The board as it looks from a chair: a rendered wooden board with rendered pieces standing on it. */
export function Board3D(props: BoardProps) {
  const { snapshot, side, movable, boardTheme, pieceTheme, size = STANDARD } = props;
  const width = Math.floor(props.width);
  const { aspect, corners } = layoutFor(size);
  const top = (HEADROOM / (size.files + 1)) * width;
  const height = top + aspect * width;
  const view = useMemo(
    () => makeProjection(corners.map(([x, y]) => ({ x: x! * width, y: top + y! * width })), size),
    [corners, width, top, size],
  );
  const {
    selected, setSelected, promoting, setPromoting, dragging, setDragging, hover, setHover,
    dropped, pieces, gone, targets, own, attempt, tap,
  } = useBoardPlay(props);
  const drag = useRef(new Animated.ValueXY()).current;

  const spot = (square: string) => squareSpot(square, side, size, view);
  const under = (x: number, y: number) => {
    const { col, row } = view.toBoard(x, y);
    return cellToSquare(Math.floor(col), Math.floor(row), side, size);
  };
  /** What a finger at this point is meant to touch. */
  const aimedAt = (x: number, y: number) => {
    const could: Target[] = Object.entries(snapshot.pieces)
      .filter(([square, p]) => p.color === movable || targets.has(square))
      .map(([square, p]) => ({ square, aim: AIM[p.type] }));
    for (const square of targets) if (!snapshot.pieces[square]) could.push({ square, aim: 0 });
    return nearestTarget({ x, y }, could, spot) ?? under(x, y);
  };

  // The gesture handlers are created once, so they reach current values through a ref.
  const latest = useRef({ tap, attempt, own, spot, under, aimedAt, selected });
  latest.current = { tap, attempt, own, spot, under, aimedAt, selected };

  const pan = useMemo(() => {
    let start: { square: string; before: string | null; own: boolean } | null = null;
    let moved = false;
    // The square below the held piece's foot, not below the finger.
    const below = (dx: number, dy: number) => {
      const from = latest.current.spot(start!.square);
      return latest.current.under(from.x + dx, from.y + dy);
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
        const { locationX, locationY } = e.nativeEvent;
        const l = latest.current;
        const square = l.aimedAt(locationX, locationY);
        moved = false;
        if (square) start = { square, before: l.selected, own: l.own(square) };
      },
      onPanResponderMove: (_e, g) => {
        if (!start?.own) return;
        if (!moved && Math.hypot(g.dx, g.dy) < DRAG_START) return;
        drag.setValue({ x: g.dx, y: g.dy });
        if (!moved) {
          moved = true;
          feedback('lift');
          setSelected(start.square);
          setDragging(start.square);
        }
        setHover(below(g.dx, g.dy));
      },
      onPanResponderRelease: (_e, g) => {
        const s = start;
        if (!s) return;
        const l = latest.current;
        if (moved) {
          const to = below(g.dx, g.dy);
          if (to && to !== s.square) l.attempt(s.square, to, true);
        } else l.tap(s.square, s.before);
        reset();
      },
      onPanResponderTerminate: reset,
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [drag]);

  const outline = (square: string) => {
    const { col, row } = squareToCell(square, side, size);
    return [[col, row], [col + 1, row], [col + 1, row + 1], [col, row + 1]]
      .map(([c, r]) => view.toScreen(c!, r!))
      .map((p) => `${p.x},${p.y}`)
      .join(' ');
  };

  const squares: string[] = [];
  for (let row = 0; row < size.ranks; row++) {
    for (let col = 0; col < size.files; col++) squares.push(cellToSquare(col, row, side, size)!);
  }
  const marked = new Set([snapshot.lastMove?.from, snapshot.lastMove?.to].filter((s) => s !== undefined));
  const check = snapshot.checkSquare;
  const starred = (props.stars ?? []).filter((s) => snapshot.pieces[s]);
  const openStars = (props.stars ?? []).filter((s) => !snapshot.pieces[s]);
  const edge = view.cellWidth(size.ranks) * 0.16;

  return (
    <View style={{ width, height, alignSelf: 'center' }}>
      <Image
        source={BOARD_ART[boardTheme.id]![size.files]!}
        style={{ position: 'absolute', left: 0, top, width, height: aspect * width }}
        fadeDuration={0}
      />

      {/* The names of the files and ranks, on the frame. */}
      <View style={StyleSheet.absoluteFill} pointerEvents="none" importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
        {Array.from({ length: size.files }, (_, i) => {
          const at = view.toScreen(i + 0.5, size.ranks);
          return <Text key={`f${i}`} style={[styles.coord, { left: at.x - 8, top: at.y + edge - 7 }]} allowFontScaling={false}>{cellToSquare(i, 0, side, size)![0]}</Text>;
        })}
        {Array.from({ length: size.ranks }, (_, i) => {
          const at = view.toScreen(0, i + 0.5);
          return <Text key={`r${i}`} style={[styles.coord, { left: at.x - edge - 8, top: at.y - 7 }]} allowFontScaling={false}>{cellToSquare(0, i, side, size)!.slice(1)}</Text>;
        })}
      </View>

      {/* Lights on the board: the last move, the chosen piece, check, and where it can go. */}
      <Svg width={width} height={height} style={StyleSheet.absoluteFill} pointerEvents="none">
        <Defs>
          <RadialGradient id="check" cx="50%" cy="50%" r="60%">
            <Stop offset="0" stopColor="#FF3B2A" stopOpacity={0.95} />
            <Stop offset="0.55" stopColor="#E02B1C" stopOpacity={0.7} />
            <Stop offset="1" stopColor="#B01208" stopOpacity={0.25} />
          </RadialGradient>
        </Defs>
        {[...marked].map((square) => <Polygon key={square} points={outline(square)} fill={boardTheme.glow} fillOpacity={0.42} />)}
        {selected && (
          <Polygon points={outline(selected)} fill={boardTheme.glow} fillOpacity={0.5} stroke={boardTheme.glow} strokeWidth={2} />
        )}
        {starred.map((square) => <Polygon key={`star-${square}`} points={outline(square)} fill="#FFD24A" fillOpacity={0.75} stroke="#FFF0B8" strokeWidth={2} />)}
        {check && <Polygon points={outline(check)} fill="url(#check)" />}
        {hover && targets.has(hover) && <Polygon points={outline(hover)} fill="#fff" fillOpacity={0.28} stroke="#fff" strokeWidth={2.5} />}
        {[...targets].map((square) => {
          const s = spot(square);
          const taken = snapshot.pieces[square] !== undefined;
          const r = s.cell * (taken ? 0.43 : 0.15);
          return taken ? (
            <Ellipse key={square} cx={s.x} cy={s.y} rx={r} ry={r * 0.82} fill="none" stroke={boardTheme.target} strokeWidth={s.cell * 0.075} />
          ) : (
            <Ellipse key={square} cx={s.x} cy={s.y} rx={r} ry={r * 0.82} fill={boardTheme.target} stroke="rgba(0,0,0,0.35)" strokeWidth={1} />
          );
        })}
      </Svg>
      {openStars.length > 0 && <BoardStars width={width} height={height} spot={spot} stars={openStars} />}

      <View style={StyleSheet.absoluteFill} pointerEvents="none">
        {gone.map((p) => (
          <StandingPiece key={p.id} piece={p} view={view} side={side} size={size} theme={pieceTheme} drag={null} dropped={dropped} taken />
        ))}
        {pieces.map((p) => (
          <StandingPiece
            key={p.id}
            piece={p}
            view={view}
            side={side}
            size={size}
            theme={pieceTheme}
            drag={dragging === p.square ? drag : null}
            dropped={dropped}
            fallen={props.mated?.square === p.square}
          />
        ))}
      </View>

      {starred.length > 0 && (
        <PieceStars
          width={width}
          height={height}
          stars={starred.map((square) => {
            const { x, y, cell } = spot(square);
            // Just over the piece's head: it is aimed at by its middle.
            return { square, x, y: y - cell * (AIM[snapshot.pieces[square]!.type] * 2 + 0.42), size: cell * 0.62 };
          })}
        />
      )}
      {props.arrows && <BoardArrows width={width} height={height} spot={spot} arrows={props.arrows} />}
      {props.mated && <MateEffect at={spot(props.mated.square)} size={spot(props.mated.square).cell} won={props.mated.won} />}

      {/* Screen readers get one plain box for each square. */}
      {squares.map((square) => {
        const s = spot(square);
        return (
          <View
            key={square}
            testID={`square-${square}`}
            pointerEvents="none"
            accessible
            accessibilityRole="button"
            accessibilityLabel={squareLabel(square, snapshot.pieces[square], targets.has(square), square === check, props.stars?.includes(square))}
            accessibilityState={{ selected: square === selected }}
            accessibilityActions={[{ name: 'activate' }]}
            onAccessibilityAction={() => tap(square, selected)}
            style={{ position: 'absolute', left: s.x - s.cell / 2, top: s.y - s.cell * 0.41, width: s.cell, height: s.cell * 0.82 }}
          />
        );
      })}

      <View testID="board-touch" style={StyleSheet.absoluteFill} importantForAccessibility="no" accessibilityElementsHidden {...pan.panHandlers} />

      {promoting && (
        <PromotionPicker
          color={snapshot.pieces[promoting.from]?.color ?? 'w'}
          cell={width / (size.files + 1)}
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

interface StandingPieceProps {
  piece: TrackedPiece;
  view: Projection;
  side: Color;
  size: BoardSize;
  theme: PieceTheme;
  drag: Animated.ValueXY | null;
  dropped: React.RefObject<string | null>;
  /** Being captured: stays until the other piece arrives, then fades. */
  taken?: boolean;
  /** A beaten king, knocked over. */
  fallen?: boolean;
}

/** One piece and its shadow. It rises a little as it moves, and looks bigger as it comes nearer. */
const StandingPiece = memo(function StandingPiece({ piece, view, side, size, theme, drag, dropped, taken, fallen = false }: StandingPieceProps) {
  const fall = useFall(fallen);
  const to = squareSpot(piece.square, side, size, view);
  const last = useRef({ square: piece.square, side, view });
  const from = useRef(to);
  const progress = useRef(new Animated.Value(1));
  const lift = useRef(new Animated.Value(0)).current;
  const opacity = useRef(new Animated.Value(1)).current;
  /** Where it last came to rest. */
  const [resting, setResting] = useState(piece.square);

  // Worked out while drawing, so the piece never flashes on its new square before setting off.
  const before = last.current;
  if (before.square !== piece.square || before.side !== side || before.view !== view) {
    const travels = before.square !== piece.square && before.side === side && before.view === view && dropped.current !== piece.square;
    from.current = travels ? squareSpot(before.square, side, size, view) : to;
    if (before.square !== piece.square) dropped.current = null;
    last.current = { square: piece.square, side, view };
    // A new value for each trip: changing the old one while drawing would redraw other pieces.
    progress.current = new Animated.Value(travels ? 0 : 1);
  }
  const travel = progress.current;
  useEffect(() => {
    const move = Animated.timing(travel, { toValue: 1, duration: SLIDE_MS, easing: Easing.inOut(Easing.cubic), useNativeDriver: native });
    move.start(({ finished }) => finished && setResting(piece.square));
    return () => move.stop();
  }, [piece.square, side, view, travel]);
  useEffect(() => {
    Animated.spring(lift, { toValue: drag ? 1 : 0, speed: 40, bounciness: 4, useNativeDriver: native }).start();
  }, [drag, lift]);
  useEffect(() => {
    if (taken) Animated.timing(opacity, { toValue: 0, delay: SLIDE_MS * 0.6, duration: 140, useNativeDriver: native }).start();
  }, [taken, opacity]);

  const start = from.current;
  const unit = to.cell;
  const near = start.cell / unit;
  const slides = resting !== piece.square && (start.x !== to.x || start.y !== to.y);
  const between = (a: number, b: number) => travel.interpolate({ inputRange: [0, 1], outputRange: [a, b] });
  const hop = travel.interpolate({ inputRange: [0, 0.5, 1], outputRange: [0, slides ? -0.2 * unit : 0, 0] });
  const ground = [{ translateX: between(start.x - to.x, 0) }, { translateY: between(start.y - to.y, 0) }];
  const w = SPRITE.width * unit;
  const h = SPRITE.height * unit;
  const foot = SPRITE.below * unit;
  const sw = SHADOW.width * unit;
  const sh = SHADOW.height * unit;

  return (
    <>
      <Animated.View style={{ position: 'absolute', left: to.x, top: to.y, zIndex: 0, opacity: fallen ? 0 : opacity, transform: ground }}>
        <Animated.View style={{ transform: drag ? [{ translateX: drag.x }, { translateY: drag.y }] : [] }}>
          <Image source={SHADOW_ART[piece.type]} fadeDuration={0} style={{ position: 'absolute', left: -sw / 2, top: SHADOW.below * unit - sh, width: sw, height: sh }} />
        </Animated.View>
      </Animated.View>
      <Animated.View style={{ position: 'absolute', left: to.x, top: to.y, zIndex: drag || slides ? ABOVE_ALL + to.row : 1 + to.row, opacity, transform: ground }}>
        {/* Kept apart from the slide: one is driven natively, the other follows the finger. */}
        <Animated.View style={{ transform: drag ? [{ translateX: drag.x }, { translateY: drag.y }] : [] }}>
          <Animated.View
            style={{
              transform: [
                { translateY: hop },
                { translateY: lift.interpolate({ inputRange: [0, 1], outputRange: [0, -HELD * unit] }) },
                { scale: between(near, 1) },
                { scale: lift.interpolate({ inputRange: [0, 1], outputRange: [1, 1.14] }) },
                // Falls towards the middle of the board, so it never leaves the screen.
                { rotate: fall.interpolate({ inputRange: [-1, 1], outputRange: to.x > view.toScreen(size.files / 2, 0).x ? ['84deg', '-84deg'] : ['-84deg', '84deg'] }) },
              ],
            }}
          >
            <Image
              source={PIECE_ART[theme.id]![`${piece.color}${piece.type}`]}
              fadeDuration={0}
              style={{ position: 'absolute', left: -w / 2, top: foot - h, width: w, height: h }}
            />
          </Animated.View>
        </Animated.View>
      </Animated.View>
    </>
  );
});

const styles = StyleSheet.create({
  coord: { position: 'absolute', width: 16, textAlign: 'center', fontSize: 10, lineHeight: 14, fontFamily: font.bold, color: '#D9B877' },
});
