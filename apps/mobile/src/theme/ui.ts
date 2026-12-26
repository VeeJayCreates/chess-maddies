/** Green baize, boxwood and brass, taken from the board itself. */
export const ui = {
  bg: '#0E1713',
  bgTop: '#1C2F27',
  surface: '#1A2822',
  raised: '#26382F',
  line: '#33483E',
  /** The thin light edge along the top of raised things. */
  shine: 'rgba(255,244,220,0.10)',
  text: '#F5EFE0',
  muted: '#A7B5AB',
  accent: '#E7BC6C',
  accentLight: '#F6DB9E',
  accentDark: '#C48F3C',
  onAccent: '#2A1B06',
  danger: '#F08A78',
  good: '#8FCB9B',
} as const;

export const space = { xs: 4, s: 8, m: 12, l: 16, xl: 24 } as const;
export const radius = { s: 12, m: 20 } as const;

/** Android needs a separate font family for each weight, so weights are chosen by name. */
export const font = {
  regular: 'Figtree_400Regular',
  medium: 'Figtree_500Medium',
  semi: 'Figtree_600SemiBold',
  bold: 'Figtree_700Bold',
  display: 'Gloock_400Regular',
} as const;
