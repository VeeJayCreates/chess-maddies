import { createAudioPlayer, setAudioModeAsync, type AudioPlayer } from 'expo-audio';
import * as Haptics from 'expo-haptics';
import { Platform } from 'react-native';
import { MATE, type SoundName } from '../game/sounds';

const FILES: Record<SoundName, number> = {
  move: require('../../assets/sounds/move.wav'),
  opponent: require('../../assets/sounds/opponent.wav'),
  capture: require('../../assets/sounds/capture.wav'),
  castle: require('../../assets/sounds/castle.wav'),
  check: require('../../assets/sounds/check.wav'),
  checkmate: require('../../assets/sounds/checkmate.wav'),
  promote: require('../../assets/sounds/promote.wav'),
  illegal: require('../../assets/sounds/illegal.wav'),
  lift: require('../../assets/sounds/lift.wav'),
  tap: require('../../assets/sounds/tap.wav'),
  start: require('../../assets/sounds/start.wav'),
  win: require('../../assets/sounds/win.wav'),
  lose: require('../../assets/sounds/lose.wav'),
  draw: require('../../assets/sounds/draw.wav'),
};

const light = () => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
const medium = () => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
const heavy = () => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy);
const wait = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
const FEEL: Partial<Record<SoundName, () => Promise<void>>> = {
  move: light,
  opponent: light,
  capture: medium,
  castle: medium,
  promote: medium,
  check: async () => {
    await heavy();
    await wait(130);
    await heavy();
  },
  checkmate: async () => {
    await heavy();
    // The king hits the board.
    await wait(MATE.landsMs);
    await heavy();
    await wait(90);
    await heavy();
  },
  lift: () => Haptics.selectionAsync(),
  tap: () => Haptics.selectionAsync(),
  illegal: () => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning),
  win: () => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success),
  lose: () => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error),
};

const players: Partial<Record<SoundName, AudioPlayer>> = {};
let sound = true;
let vibration = true;

/** Loads every sound up front, so the first move isn't late. */
export function prepareSounds() {
  // Plays over the player's own music. Many phones are always on vibrate, where the default would
  // leave the game silent, so the media volume and the Sounds setting decide instead.
  setAudioModeAsync({ interruptionMode: 'mixWithOthers', playsInSilentMode: true }).catch(ignore);
  for (const name of Object.keys(FILES) as SoundName[]) {
    try {
      players[name] ??= createAudioPlayer(FILES[name]);
    } catch (e) {
      console.warn(`Could not load the ${name} sound:`, e);
    }
  }
}

export function setFeedback(on: { sound: boolean; vibration: boolean }) {
  sound = on.sound;
  vibration = on.vibration;
}

/** Plays a sound with its matching vibration. Neither may ever interrupt a game. */
export function feedback(name: SoundName) {
  if (sound) void play(name).catch(ignore);
  if (vibration && Platform.OS !== 'web') FEEL[name]?.().catch(ignore);
}

async function play(name: SoundName) {
  const player = players[name];
  if (!player) return;
  // A finished sound stays at its end until it's rewound.
  if (player.currentTime > 0) await player.seekTo(0);
  player.play();
}

const ignore = () => {};
