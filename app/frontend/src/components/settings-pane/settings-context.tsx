import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import {
  DEFAULT_APPLICATION_SETTINGS,
  type ApplicationSettings,
  type SettingsHost,
  type UiTheme,
} from "./settings-model.js";
import { SettingsThemePreferenceProvider, ThemeScope } from "./theme-scope.js";

export interface SettingsContextValue {
  /** Current settings. Equals {@link DEFAULT_APPLICATION_SETTINGS} until the host load resolves. */
  readonly settings: ApplicationSettings;
  /** True while the initial load from the host is in flight. */
  readonly loading: boolean;
  /** Replace all settings. Updates state immediately and persists via the host. */
  setSettings(next: ApplicationSettings): void;
  /** Convenience updater for the theme setting. */
  setTheme(theme: UiTheme): void;
  /** Convenience updater for the name on review comments. */
  setReviewerName(name: string): void;
}

const SettingsContext = createContext<SettingsContextValue | null>(null);

export interface SettingsProviderProps {
  /** Backend that loads and persists settings (typically the shell host). */
  readonly host: SettingsHost;
  readonly children: ReactNode;
}

/**
 * Owns settings state and its persistence lifecycle. Loads once from the host on mount and writes
 * back through the host on every change, so neither the shell nor the workspace has to mediate
 * settings changes — the {@link SettingsPane} reads and updates this store directly.
 */
export function SettingsProvider({ host, children }: SettingsProviderProps) {
  const [settings, setSettingsState] = useState<ApplicationSettings>(DEFAULT_APPLICATION_SETTINGS);
  const [loading, setLoading] = useState(true);
  const hostRef = useRef(host);
  hostRef.current = host;

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    host
      .loadSettings()
      .then((loaded) => {
        if (cancelled) return;
        if (loaded) setSettingsState({ ...DEFAULT_APPLICATION_SETTINGS, ...loaded });
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [host]);

  // One at a time: typing a name saves on every key, and an older save must not finish last.
  const savingRef = useRef<Promise<void>>(Promise.resolve());
  const settingsRef = useRef(settings);
  settingsRef.current = settings;

  const setSettings = useCallback((next: ApplicationSettings) => {
    settingsRef.current = next;
    setSettingsState(next);
    savingRef.current = savingRef.current
      .then(() => hostRef.current.saveSettings(next))
      .catch((error: unknown) => console.error("could not save the settings:", error));
  }, []);

  const setTheme = useCallback(
    (theme: UiTheme) => {
      if (settingsRef.current.theme !== theme) setSettings({ ...settingsRef.current, theme });
    },
    [setSettings],
  );

  const setReviewerName = useCallback(
    (reviewerName: string) => setSettings({ ...settingsRef.current, reviewerName }),
    [setSettings],
  );

  const value = useMemo<SettingsContextValue>(
    () => ({ settings, loading, setSettings, setTheme, setReviewerName }),
    [settings, loading, setSettings, setTheme, setReviewerName],
  );

  return (
    <SettingsContext.Provider value={value}>
      <SettingsThemePreferenceProvider theme={settings.theme}>
        <ThemeScope theme={settings.theme} className="h-full min-h-0 min-w-0">
          {children}
        </ThemeScope>
      </SettingsThemePreferenceProvider>
    </SettingsContext.Provider>
  );
}

/** Read the settings store. Must be called within a {@link SettingsProvider}. */
export function useSettings(): SettingsContextValue {
  const ctx = useContext(SettingsContext);
  if (!ctx) {
    throw new Error("useSettings must be used within a <SettingsProvider>.");
  }
  return ctx;
}
