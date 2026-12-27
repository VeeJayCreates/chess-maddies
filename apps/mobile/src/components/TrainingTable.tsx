import type { Color } from '@chess/core';
import { useState, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { useSettings } from '../storage/SettingsProvider';
import { font, radius, space, ui } from '../theme/ui';
import { Board } from './Board';
import { boardAspect } from './Board3D';
import { Icon } from './Icon';
import { Screen } from './Screen';
import { Text } from './Text';
import type { BoardProps } from './use-board-play';

interface Props extends Pick<BoardProps, 'snapshot' | 'movable' | 'destinations' | 'needsPromotion' | 'onMove' | 'mated' | 'stars' | 'arrows'> {
  side: Color;
  /** How far along, from 0 to 1. */
  progress: number;
  heading: string;
  text: string;
  tone?: 'plain' | 'good' | 'bad';
  /** Buttons, in one row. */
  children: ReactNode;
}

/** Room for the words and buttons, enough for five lines on the narrowest phones. */
const BELOW = 214;

/** A board with something to do on it and a few words about it, for lessons, puzzles and reviews. */
export function TrainingTable({ side, progress, heading, text, tone = 'plain', children, ...board }: Props) {
  const { view, boardTheme, pieceTheme } = useSettings();
  const [area, setArea] = useState<{ width: number; height: number } | null>(null);
  const aspect = view === '3d' ? boardAspect() : 1;
  const width = area ? Math.max(200, Math.min(area.width - (view === '3d' ? 4 : space.s * 2), (area.height - BELOW - 20) / aspect, 700)) : 0;
  const column = area ? Math.min(area.width - space.m * 2, Math.max(width, 420)) : 0;
  const color = tone === 'good' ? ui.good : tone === 'bad' ? ui.danger : ui.accentLight;

  return (
    <Screen>
      <View style={styles.area} onLayout={(e) => setArea(e.nativeEvent.layout)}>
        {area && (
          <>
            <View style={[styles.track, { width: column }]} accessibilityRole="progressbar" accessibilityValue={{ min: 0, max: 100, now: Math.round(progress * 100) }}>
              <View style={[styles.done, { width: `${Math.round(progress * 100)}%` }]} />
            </View>
            <View style={styles.play}>
              <Board {...board} width={width} side={side} boardTheme={boardTheme} pieceTheme={pieceTheme} />
            </View>
            <View style={[styles.card, { width: column }]}>
              <View style={{ flex: 1 }} accessibilityLiveRegion="polite">
                <View style={styles.headingRow}>
                  {tone !== 'plain' && <Icon name={tone === 'good' ? 'check' : 'restart'} size={18} color={color} />}
                  <Text style={[styles.heading, { color }]} maxFontSizeMultiplier={1.2} numberOfLines={1}>{heading}</Text>
                </View>
                <Text style={styles.text} maxFontSizeMultiplier={1.15}>{text}</Text>
              </View>
              <View style={styles.buttons}>{children}</View>
            </View>
          </>
        )}
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  area: { flex: 1, alignItems: 'center', paddingVertical: space.s },
  track: { height: 6, borderRadius: 3, backgroundColor: 'rgba(0,0,0,0.35)', overflow: 'hidden' },
  done: { height: 6, borderRadius: 3, backgroundColor: ui.accent },
  play: { flex: 1, justifyContent: 'center' },
  card: { height: BELOW - space.s, padding: space.m, paddingTop: space.s + 2, borderRadius: radius.m, backgroundColor: ui.surface, borderWidth: 1, borderColor: ui.shine, gap: space.s },
  headingRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  heading: { fontSize: 20, lineHeight: 26, fontFamily: font.display, flexShrink: 1 },
  text: { fontSize: 15, lineHeight: 21, marginTop: 2 },
  buttons: { flexDirection: 'row', gap: space.s },
});
