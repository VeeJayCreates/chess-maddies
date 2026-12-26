import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { boardThemeById, pieceThemeById, type BoardTheme, type PieceTheme } from '../theme/board-themes';
import { KEYS, load, store } from './storage';

interface Settings {
  boardTheme: string;
  pieceTheme: string;
}

interface SettingsValue {
  boardTheme: BoardTheme;
  pieceTheme: PieceTheme;
  update(change: Partial<Settings>): void;
}

const DEFAULTS: Settings = { boardTheme: 'tournament', pieceTheme: 'classic' };
const SettingsContext = createContext<SettingsValue | null>(null);

export function SettingsProvider({ children }: { children: ReactNode }) {
  const [settings, setSettings] = useState<Settings | null>(null);

  useEffect(() => {
    load<Settings>(KEYS.settings).then((s) => setSettings({ ...DEFAULTS, ...s }));
  }, []);

  const update = useCallback((change: Partial<Settings>) => {
    setSettings((old) => {
      const next = { ...DEFAULTS, ...old, ...change };
      void store(KEYS.settings, next);
      return next;
    });
  }, []);

  const value = useMemo(
    () =>
      settings && {
        boardTheme: boardThemeById(settings.boardTheme),
        pieceTheme: pieceThemeById(settings.pieceTheme),
        update,
      },
    [settings, update],
  );
  // Reading settings takes a few milliseconds; waiting avoids a flash of the wrong theme.
  if (!value) return null;
  return <SettingsContext.Provider value={value}>{children}</SettingsContext.Provider>;
}

export function useSettings(): SettingsValue {
  const value = useContext(SettingsContext);
  if (!value) throw new Error('useSettings must be used inside SettingsProvider');
  return value;
}
