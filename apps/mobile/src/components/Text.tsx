import { Text as NativeText, type TextProps } from 'react-native';
import { font, ui } from '../theme/ui';

const base = { fontFamily: font.regular, color: ui.text } as const;

/** All text in the app, so it always uses the app's own typeface. */
export function Text({ style, ...props }: TextProps) {
  return <NativeText maxFontSizeMultiplier={1.5} {...props} style={[base, style]} />;
}
