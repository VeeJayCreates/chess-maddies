import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { boardThemeById, pieceThemeById, type BoardTheme, type PieceTheme } from '../theme/board-themes';
import { setFeedback } from '../sound/feedback';
import { KEYS, load, store } from './storage';

interface Settings {
  /** Tilted, or seen from straight above. */
  view: '3d' | 'flat';
  boardTheme: string;
  pieceTheme: string;
  sound: boolean;
  vibration: boolean;
}

interface SettingsValue extends Pick<Settings, 'view' | 'sound' | 'vibration'> {
  boardTheme: BoardTheme;
  pieceTheme: PieceTheme;
  update(change: Partial<Settings>): void;
}

const DEFAULTS: Settings = { view: '3d', boardTheme: 'walnut', pieceTheme: 'boxwood', sound: true, vibration: true };
const SettingsContext = createContext<SettingsValue | null>(null);

export function SettingsProvider({ children }: { children: ReactNode }) {
  const [settings, setSettings] = useState<Settings | null>(null);

  useEffect(() => {
    load<Settings>(KEYS.settings).then((s) => setSettings({ ...DEFAULTS, ...s }));
  }, []);

  useEffect(() => {
    if (settings) setFeedback(settings);
  }, [settings]);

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
        view: settings.view,
        sound: settings.sound,
        vibration: settings.vibration,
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
