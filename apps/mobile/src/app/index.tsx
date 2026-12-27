import { router, useFocusEffect, type Href } from 'expo-router';
import { LinearGradient } from 'expo-linear-gradient';
import { useCallback, useState } from 'react';
import { Image, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useAccount } from '../account/AccountProvider';
import { Avatar } from '../components/Avatar';
import { Icon, type IconName } from '../components/Icon';
import { Press } from '../components/Press';
import { Text } from '../components/Text';
import { levelById } from '../engine/levels';
import { ComputerGame, type SavedComputerGame } from '../game/computer-game';
import { LocalGame, type SavedLocalGame } from '../game/local-game';
import { MINI_RULES, STANDARD_RULES } from '../game/rules';
import { usePoints } from '../points/PointsProvider';
import { KEYS, load } from '../storage/storage';
import { SCENE_ART } from '../theme/art';
import { font, radius, space, ui } from '../theme/ui';

interface Unfinished {
  level: string;
  move: number;
}

export default function Home() {
  const { me } = useAccount();
  const { total } = usePoints();
  const { width, height } = useWindowDimensions();
  const [saved, setSaved] = useState<Unfinished | null>(null);
  const [miniWaiting, setMiniWaiting] = useState(false);
  const [localWaiting, setLocalWaiting] = useState(false);

  useFocusEffect(
    useCallback(() => {
      let current = true;
      load<SavedComputerGame>(KEYS.computerGame).then((s) => {
        const game = s && ComputerGame.restore(STANDARD_RULES, s);
        const state = game?.getState().snapshot;
        const waiting = game && state && !state.result.over && state.moves.length > 0;
        if (current) setSaved(waiting ? { level: levelById(game.levelId).name, move: Math.floor(state.moves.length / 2) + 1 } : null);
      });
      load<SavedComputerGame>(KEYS.miniGame).then((s) => {
        const state = s && ComputerGame.restore(MINI_RULES, s)?.getState().snapshot;
        if (current) setMiniWaiting(!!state && !state.result.over && state.moves.length > 0);
      });
      load<SavedLocalGame>(KEYS.localGame).then((s) => {
        const state = LocalGame.restore(s)?.getState().snapshot;
        if (current) setLocalWaiting(!!state && !state.result.over && state.moves.length > 0);
      });
      return () => {
        current = false;
      };
    }, []),
  );

  const heroHeight = Math.min(Math.max(height * 0.45, 250), 460);
  const heroSize = Math.max(Math.min(width, 640), heroHeight);
  const go = (to: Href) => () => router.push(to);

  return (
    <LinearGradient colors={['#13211B', ui.bg, '#0A110E']} style={{ flex: 1 }}>
      <ScrollView contentContainerStyle={{ flexGrow: 1, paddingBottom: space.xl }} bounces={false}>
        <View style={{ height: heroHeight, overflow: 'hidden', alignItems: 'center' }}>
          <Image source={SCENE_ART.hero} style={{ position: 'absolute', bottom: 0, width: heroSize, height: heroSize }} fadeDuration={250} accessible={false} />
          <LinearGradient colors={['rgba(14,23,19,0)', 'rgba(14,23,19,0.55)', ui.bg]} locations={[0, 0.6, 1]} style={styles.fade} />
          <SafeAreaView edges={['top', 'left', 'right']} style={styles.top}>
            <Text style={styles.title} accessibilityRole="header" accessibilityLabel="Chess Maddies" maxFontSizeMultiplier={1.1}>
              Chess{'\n'}<Text style={styles.titleGold}>Maddies</Text>
            </Text>
            <Press accessibilityRole="button" accessibilityLabel={`${total} points. Leaderboard`} onPress={go('/leaderboard')} style={styles.round}>
              <View style={[styles.roundIcon, styles.points]}>
                <Icon name="star" size={18} color={ui.accent} />
                <Text style={styles.total} maxFontSizeMultiplier={1.2}>{total.toLocaleString()}</Text>
              </View>
            </Press>
            <Press
              accessibilityRole="button"
              accessibilityLabel={me ? `Your account, ${me.username}, rating ${me.stats.standard.rating}` : 'Account'}
              onPress={go('/account')}
              style={styles.round}
            >
              {me ? <Avatar id={me.avatar} size={44} /> : <View style={styles.roundIcon}><Icon name="user" /></View>}
            </Press>
            <Press accessibilityRole="button" accessibilityLabel="Settings" onPress={go('/settings')} style={styles.round}>
              <View style={styles.roundIcon}><Icon name="settings" /></View>
            </Press>
          </SafeAreaView>
        </View>

        <View style={styles.actions}>
          {saved ? (
            <Lead title="Continue your game" detail={`${saved.level} level, move ${saved.move}`} onPress={go('/computer/game')} />
          ) : (
            <Lead title="Play the computer" detail="Eight levels, from first steps to full strength" onPress={go('/computer')} />
          )}
          <View style={styles.row}>
            {saved && <Mode art="computer" title="New game" detail="Against the computer" onPress={go('/computer')} />}
            <Mode art="online" title="Play online" detail="Invite a friend" onPress={go('/online')} />
          </View>
          <View style={styles.row}>
            <Mode art="local" title="Two players" detail={localWaiting ? 'Continue your game' : 'On this phone'} onPress={go('/local')} />
            <Mode art="mini" title="Mini Chess" detail={miniWaiting ? 'Continue your game' : 'A quick 5 by 5 board'} onPress={go(miniWaiting ? '/mini/game' : '/mini')} />
          </View>
          <View style={styles.row}>
            <Link icon="learn" title="Learn" onPress={go('/learn')} />
            <Link icon="puzzle" title="Puzzles" onPress={go('/puzzles')} />
          </View>
          <Link icon="trophy" title="Leaderboard" onPress={go('/leaderboard')} />
        </View>
      </ScrollView>
    </LinearGradient>
  );
}

/** The one thing to do next. */
function Lead({ title, detail, onPress }: { title: string; detail: string; onPress(): void }) {
  return (
    <Press accessibilityRole="button" accessibilityLabel={`${title}. ${detail}`} onPress={onPress} style={styles.lead}>
      <LinearGradient colors={[ui.accentLight, ui.accent, ui.accentDark]} style={styles.leadFill}>
        <View style={styles.leadEdge} />
        <View style={{ flex: 1 }}>
          <Text style={styles.leadTitle}>{title}</Text>
          <Text style={styles.leadDetail} numberOfLines={1}>{detail}</Text>
        </View>
        <View style={styles.play}><Icon name="play" size={22} color={ui.accentLight} /></View>
      </LinearGradient>
    </Press>
  );
}

function Mode({ art, title, detail, onPress }: { art: keyof typeof SCENE_ART; title: string; detail: string; onPress(): void }) {
  return (
    <Press accessibilityRole="button" accessibilityLabel={`${title}. ${detail}`} onPress={onPress} style={styles.mode}>
      <LinearGradient colors={['#2B4337', '#16221C']} style={styles.modeFill}>
        <Image source={SCENE_ART[art]} style={styles.modeArt} resizeMode="cover" accessible={false} />
        <LinearGradient colors={['rgba(16,26,21,0)', 'rgba(16,26,21,0.94)']} style={styles.modeShade} />
        <Text style={styles.modeTitle} numberOfLines={1}>{title}</Text>
        <Text style={styles.modeDetail} numberOfLines={1}>{detail}</Text>
      </LinearGradient>
    </Press>
  );
}

function Link({ icon, title, onPress }: { icon: IconName; title: string; onPress(): void }) {
  return (
    <Press accessibilityRole="button" accessibilityLabel={title} onPress={onPress} style={[styles.link, { flex: 1 }]}>
      <View style={styles.linkRow}>
        <Icon name={icon} color={ui.accent} />
        <Text style={{ flex: 1, fontSize: 16, fontFamily: font.semi }}>{title}</Text>
        <Icon name="next" size={18} color={ui.muted} />
      </View>
    </Press>
  );
}

const styles = StyleSheet.create({
  fade: { position: 'absolute', left: 0, right: 0, bottom: 0, height: '45%' },
  top: { width: '100%', maxWidth: 560, flexDirection: 'row', alignItems: 'center', gap: space.s, paddingHorizontal: space.l, paddingTop: space.m },
  title: { flex: 1, fontSize: 30, lineHeight: 33, fontFamily: font.display },
  titleGold: { color: ui.accentLight, fontSize: 30, lineHeight: 33, fontFamily: font.display },
  round: { borderRadius: 14 },
  roundIcon: { width: 44, height: 44, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(30,46,38,0.85)', borderWidth: 1, borderColor: ui.shine },
  points: { width: 'auto', flexDirection: 'row', gap: 6, paddingHorizontal: space.m },
  total: { color: ui.accentLight, fontSize: 16, fontFamily: font.bold },
  actions: { width: '100%', maxWidth: 560, alignSelf: 'center', paddingHorizontal: space.l, gap: space.m, marginTop: -space.xl },
  lead: { borderRadius: radius.m, shadowColor: ui.accent, shadowOpacity: 0.25, shadowRadius: 16, shadowOffset: { width: 0, height: 4 } },
  leadFill: { flexDirection: 'row', alignItems: 'center', gap: space.m, borderRadius: radius.m, paddingHorizontal: space.l + 2, paddingVertical: space.l },
  leadEdge: { ...StyleSheet.absoluteFill, borderRadius: radius.m, borderWidth: 1, borderColor: 'rgba(255,255,255,0.45)' },
  leadTitle: { color: ui.onAccent, fontSize: 24, lineHeight: 30, fontFamily: font.display },
  leadDetail: { color: '#573A0C', fontSize: 14, lineHeight: 20, fontFamily: font.medium },
  play: { width: 48, height: 48, borderRadius: 24, backgroundColor: ui.onAccent, alignItems: 'center', justifyContent: 'center', paddingLeft: 2 },
  row: { flexDirection: 'row', gap: space.m },
  mode: { flex: 1, borderRadius: radius.m },
  modeFill: { height: 138, borderRadius: radius.m, overflow: 'hidden', justifyContent: 'flex-end', padding: space.m, borderWidth: 1, borderColor: ui.shine },
  modeArt: { position: 'absolute', left: 0, right: 0, top: 0, width: '100%', height: 138 },
  modeShade: { position: 'absolute', left: 0, right: 0, bottom: 0, height: 100 },
  modeTitle: { fontSize: 19, lineHeight: 24, fontFamily: font.display },
  modeDetail: { color: '#C4CFC6', fontSize: 13, lineHeight: 18 },
  link: { borderRadius: radius.m, backgroundColor: ui.surface, borderWidth: 1, borderColor: ui.shine },
  linkRow: { minHeight: 54, flexDirection: 'row', alignItems: 'center', gap: space.m, paddingHorizontal: space.l },
});
