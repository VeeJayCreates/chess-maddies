import { memo } from 'react';
import Svg, { Path } from 'react-native-svg';
import { ui } from '../theme/ui';

/** Drawn for this app on a 24-point grid. */
const PATHS = {
  flip: 'M7 4v15 M3.5 7.5 7 4l3.5 3.5 M17 20V5 M13.5 16.5 17 20l3.5-3.5',
  restart: 'M20 12a8 8 0 1 1-2.6-5.9 M20 3.5V8h-4.5',
  flag: 'M5 21V4 M5 4.5c5-3 8 2.5 14 0v9c-6 2.5-9-3-14 0',
  draw: 'M4 9.5h16 M4 14.5h16',
  rotate: 'M4 12a8 8 0 0 1 13.6-5.7L20 8.5 M20 4v4.5h-4.5 M20 12a8 8 0 0 1-13.6 5.7L4 15.5 M4 20v-4.5h4.5',
  settings: 'M4 7h9 M17 7h3 M15 4.5v5 M4 12h3 M11 12h9 M9 9.5v5 M4 17h9 M17 17h3 M15 14.5v5',
  user: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8Z M4.5 20.5c.8-3.8 3.8-5.5 7.5-5.5s6.7 1.7 7.5 5.5',
  trophy: 'M7.5 4h9v6a4.5 4.5 0 0 1-9 0V4Z M7.5 6H4.5c0 3 1 4.5 3.3 4.8 M16.5 6h3c0 3-1 4.5-3.3 4.8 M12 14.5V18 M8 20.5h8 M9.5 18h5',
  star: 'm12 3.5 2.6 5.4 5.9.8-4.3 4.1 1 5.9-5.2-2.8-5.2 2.8 1-5.9L3.5 9.7l5.9-.8L12 3.5Z',
  learn: 'M12 5.5 2.5 10 12 14.5 21.5 10 12 5.5Z M6.5 12v4.5c1.5 1.4 3.3 2 5.5 2s4-.6 5.5-2V12 M21.5 10v5.5',
  puzzle: 'M9.5 4.5a2 2 0 0 1 4 0V6H18v4.5h1.5a2 2 0 0 1 0 4H18V19h-4.5v-1.5a2 2 0 0 0-4 0V19H5V6h4.5V4.5Z',
  hint: 'M9 17.5c0-2-2.8-3.4-2.8-7a5.8 5.8 0 0 1 11.6 0c0 3.6-2.8 5-2.8 7H9Z M9.7 20.5h4.6',
  review: 'M10.5 17a6.5 6.5 0 1 0 0-13 6.5 6.5 0 0 0 0 13Z M15.3 15.3 20.5 20.5 M7.8 10.6l2 2 3.6-3.9',
  next: 'm9 5 7 7-7 7',
  play: 'M7.5 4.8v14.4c0 .8.9 1.3 1.6.9l11-7.2c.6-.4.6-1.4 0-1.8l-11-7.2c-.7-.4-1.6.1-1.6.9Z',
  share: 'M12 15V3.5 M7.5 8 12 3.5 16.5 8 M5 12.5v6.5c0 .8.7 1.5 1.5 1.5h11c.8 0 1.5-.7 1.5-1.5v-6.5',
  sound: 'M4 9.5v5h3.5L12 18.5v-13L7.5 9.5H4Z M15.5 9a4.2 4.2 0 0 1 0 6 M18 6.5a7.8 7.8 0 0 1 0 11',
  vibration: 'M8.5 4h7a1 1 0 0 1 1 1v14a1 1 0 0 1-1 1h-7a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1Z M4.5 8v8 M19.5 8v8',
  cube: 'M12 3 4 7.3v9.4L12 21l8-4.3V7.3L12 3Z M4 7.3l8 4.2 8-4.2 M12 11.5V21',
  document: 'M6 3.5h8l4.5 4.5v12.5h-12.5V3.5Z M14 3.5V8h4.5 M9 12.5h6 M9 16h6',
  check: 'm5 12.5 4.5 4.5L19 7.5',
  pin: 'M12 21c4.5-4.7 6.5-8 6.5-10.8a6.5 6.5 0 1 0-13 0C5.5 13 7.5 16.3 12 21Z M12 12.5a2.3 2.3 0 1 0 0-4.6 2.3 2.3 0 0 0 0 4.6Z',
} as const;

export type IconName = keyof typeof PATHS;

export const Icon = memo(function Icon({ name, size = 22, color = ui.text }: { name: IconName; size?: number; color?: string }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" pointerEvents="none">
      <Path d={PATHS[name]} fill={name === 'play' || name === 'star' ? color : 'none'} stroke={color} strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" />
    </Svg>
  );
});
