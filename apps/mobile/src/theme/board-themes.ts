export interface BoardTheme {
  id: string;
  name: string;
  light: string;
  dark: string;
  /** Overlay for the last move and the selected square. */
  highlight: string;
  /** Dots and rings on legal destinations. */
  hint: string;
  /** The same two on the tilted board, where they're lit from within. */
  glow: string;
  target: string;
}

export const BOARD_THEMES: readonly BoardTheme[] = [
  { id: 'walnut', name: 'Walnut', light: '#EED9B6', dark: '#A9744F', highlight: 'rgba(245,205,60,0.50)', hint: 'rgba(40,20,5,0.28)', glow: '#FFC93C', target: 'rgba(255,205,92,0.95)' },
  { id: 'tournament', name: 'Emerald', light: '#EDEBD3', dark: '#6F9155', highlight: 'rgba(250,220,60,0.50)', hint: 'rgba(20,30,20,0.28)', glow: '#FFD75E', target: 'rgba(255,214,102,0.92)' },
  { id: 'ocean', name: 'Ocean', light: '#DEE6EC', dark: '#6A8FAE', highlight: 'rgba(120,220,170,0.55)', hint: 'rgba(10,25,45,0.28)', glow: '#5FF0C0', target: 'rgba(120,245,205,0.92)' },
  { id: 'slate', name: 'Slate', light: '#D3D3D6', dark: '#7C7D88', highlight: 'rgba(235,185,80,0.55)', hint: 'rgba(15,15,25,0.30)', glow: '#FFB84A', target: 'rgba(255,196,102,0.95)' },
];

export interface PieceTheme {
  id: string;
  name: string;
  white: PieceColors;
  black: PieceColors;
}

export interface PieceColors {
  fill: string;
  stroke: string;
  /** Inner lines and the knight's eye. */
  detail: string;
}

export const PIECE_THEMES: readonly PieceTheme[] = [
  { id: 'boxwood', name: 'Boxwood', white: { fill: '#F6DFB0', stroke: '#4A2E12', detail: '#4A2E12' }, black: { fill: '#4B2412', stroke: '#1E0C04', detail: '#EBC596' } },
  { id: 'classic', name: 'Classic', white: { fill: '#FFFFFF', stroke: '#111111', detail: '#111111' }, black: { fill: '#1B1B1B', stroke: '#0A0A0A', detail: '#F2F2F2' } },
  { id: 'royal', name: 'Royal', white: { fill: '#FFF9EA', stroke: '#7A2230', detail: '#7A2230' }, black: { fill: '#26335F', stroke: '#0E1530', detail: '#DCE4FF' } },
];

export const boardThemeById = (id: string) => BOARD_THEMES.find((t) => t.id === id) ?? BOARD_THEMES[0]!;
export const pieceThemeById = (id: string) => PIECE_THEMES.find((t) => t.id === id) ?? PIECE_THEMES[0]!;
