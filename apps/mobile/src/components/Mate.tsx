import { useEffect, useRef } from 'react';
import { AccessibilityInfo, Animated, Easing, Platform, StyleSheet, View } from 'react-native';
import { MATE } from '../game/sounds';
import { font, ui } from '../theme/ui';
import { Text } from './Text';

const useNativeDriver = Platform.OS !== 'web';
const SPARKS = 16;

/** Drives a beaten king: it rocks, then falls flat and settles as the sound lands. */
export function useFall(fallen: boolean): Animated.Value {
  const fall = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (!fallen) {
      fall.setValue(0);
      return;
    }
    const to = (toValue: number, duration: number, easing = Easing.inOut(Easing.quad)) =>
      Animated.timing(fall, { toValue, duration, easing, useNativeDriver });
    const run = Animated.sequence([
      Animated.delay(MATE.fallsMs - 160),
      to(-0.1, 160),
      to(1, MATE.landsMs - MATE.fallsMs, Easing.in(Easing.quad)),
      to(0.9, 90, Easing.out(Easing.quad)),
      to(1, 90, Easing.in(Easing.quad)),
    ]);
    run.start();
    return () => run.stop();
  }, [fallen, fall]);
  return fall;
}

/** The moment of checkmate, drawn over the board: a jolt of light where the king falls, and the word itself. */
export function MateEffect({ at, size, won }: { at: { x: number; y: number }; size: number; won: boolean }) {
  const time = useRef(new Animated.Value(0)).current;
  const calm = useRef(new Animated.Value(1)).current;
  useEffect(() => {
    // Some people feel ill from things flying about, and their phone says so.
    void AccessibilityInfo.isReduceMotionEnabled().then((on) => calm.setValue(on ? 0 : 1), () => {});
    const run = Animated.timing(time, { toValue: 3200, duration: 3200, easing: Easing.linear, useNativeDriver });
    run.start();
    return () => run.stop();
  }, [time, calm]);
  const between = (inputRange: number[], outputRange: number[]) => time.interpolate({ inputRange, outputRange, extrapolate: 'clamp' });
  const hit = MATE.landsMs;
  const glow = won ? ui.accent : '#FF6A50';

  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Animated.View style={[StyleSheet.absoluteFill, styles.dim, { opacity: between([hit, hit + 200, 2700, 3200], [0, 1, 1, 0]) }]} />
      <Animated.View style={{ position: 'absolute', left: at.x, top: at.y, opacity: calm }}>
        {[0, 140].map((late) => (
          <Animated.View
            key={late}
            style={[
              styles.ring,
              {
                left: -size / 2, top: -size / 2, width: size, height: size, borderRadius: size / 2, borderColor: glow,
                opacity: between([hit + late - 1, hit + late, hit + late + 650], [0, 0.95, 0]),
                transform: [{ scale: between([hit + late, hit + late + 650], [0.4, late ? 4.5 : 6]) }, { scaleY: 0.8 }],
              },
            ]}
          />
        ))}
        {Array.from({ length: SPARKS }, (_, i) => {
          const angle = (i / SPARKS) * 2 * Math.PI + (i % 3) * 0.13;
          const far = size * (1.7 + (i % 4) * 0.55);
          const span = [hit, hit + 420, hit + 900];
          return (
            <Animated.View
              key={i}
              style={[
                styles.spark,
                {
                  backgroundColor: i % 2 ? glow : '#FFF2D2',
                  opacity: between([hit - 1, hit, hit + 500, hit + 900], [0, 1, 1, 0]),
                  transform: [
                    { translateX: between(span, [0, Math.cos(angle) * far * 0.85, Math.cos(angle) * far]) },
                    { translateY: between(span, [0, Math.sin(angle) * far * 0.8 - size * 0.4, Math.sin(angle) * far * 0.8 + size * 0.5]) },
                    { rotate: `${Math.round((angle * 180) / Math.PI)}deg` },
                  ],
                },
              ]}
            />
          );
        })}
      </Animated.View>
      <Animated.View
        style={[
          styles.word,
          {
            opacity: between([hit, hit + 140, 2700, 3200], [0, 1, 1, 0]),
            transform: [{ scale: between([hit, hit + 160, hit + 260, 2700, 3200], [1.35, 0.95, 1, 1.03, 1.1]) }],
          },
        ]}
      >
        <Text style={[styles.text, !won && { color: '#FFD9CF' }]} allowFontScaling={false} adjustsFontSizeToFit numberOfLines={1}>Checkmate</Text>
      </Animated.View>
    </View>
  );
}

/** Shakes whatever it wraps as the king lands. */
export function MateShake({ on, children }: { on: boolean; children: React.ReactNode }) {
  const x = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (!on) return;
    let stopped = false;
    void AccessibilityInfo.isReduceMotionEnabled().then((calm) => {
      if (calm || stopped) return;
      Animated.sequence([
        Animated.delay(MATE.landsMs),
        ...[7, -6, 4, -3, 1.5, 0].map((toValue) => Animated.timing(x, { toValue, duration: 48, useNativeDriver })),
      ]).start();
    }, () => {});
    return () => {
      stopped = true;
      x.stopAnimation();
      x.setValue(0);
    };
  }, [on, x]);
  return <Animated.View style={{ transform: [{ translateX: x }] }}>{children}</Animated.View>;
}

const styles = StyleSheet.create({
  dim: { backgroundColor: 'rgba(8,14,11,0.42)', borderRadius: 10 },
  ring: { position: 'absolute', borderWidth: 3 },
  spark: { position: 'absolute', left: -5, top: -1.5, width: 10, height: 3, borderRadius: 2 },
  word: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 12 },
  text: {
    color: ui.accentLight, fontSize: 58, lineHeight: 72, fontFamily: font.display, textAlign: 'center',
    textShadowColor: 'rgba(0,0,0,0.85)', textShadowRadius: 18, textShadowOffset: { width: 0, height: 4 },
  },
});
