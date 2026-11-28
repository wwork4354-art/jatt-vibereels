import { useSyncExternalStore } from 'react';

export type AppThemeId =
  | 'black'
  | 'green'
  | 'yellow'
  | 'blue'
  | 'white'
  | 'red'
  | 'sky'
  | 'purple';

export interface AppThemeOption {
  id: AppThemeId;
  label: string;
  swatchHex: string;
  ringHex: string;
  isLight?: boolean;
}

export const APP_THEME_OPTIONS: AppThemeOption[] = [
  { id: 'black', label: 'Black', swatchHex: '#0a0a0a', ringHex: '#ec4899' },
  { id: 'green', label: 'Green', swatchHex: '#10b981', ringHex: '#34d399' },
  { id: 'yellow', label: 'Yellow', swatchHex: '#eab308', ringHex: '#facc15' },
  { id: 'blue', label: 'Blue', swatchHex: '#2563eb', ringHex: '#60a5fa' },
  { id: 'white', label: 'White', swatchHex: '#f8fafc', ringHex: '#0f172a', isLight: true },
  { id: 'red', label: 'Red', swatchHex: '#ef4444', ringHex: '#f87171' },
  { id: 'sky', label: 'Sky', swatchHex: '#0ea5e9', ringHex: '#38bdf8' },
  { id: 'purple', label: 'Purple', swatchHex: '#9333ea', ringHex: '#c084fc' },
];

const APP_THEME_STORAGE_KEY = 'jatt_vibereels_app_theme_v1';
const VALID_THEME_IDS = new Set<AppThemeId>(APP_THEME_OPTIONS.map((t) => t.id));

let currentTheme: AppThemeId = 'black';
const listeners = new Set<() => void>();

function readStoredTheme(): AppThemeId {
  try {
    if (typeof window === 'undefined') return 'black';
    const raw = window.localStorage.getItem(APP_THEME_STORAGE_KEY);
    if (raw && VALID_THEME_IDS.has(raw as AppThemeId)) {
      return raw as AppThemeId;
    }
  } catch {
    // ignore storage errors
  }
  return 'black';
}

function applyThemeToDom(themeId: AppThemeId): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  root.setAttribute('data-app-theme', themeId);
  if (themeId === 'white') {
    root.classList.remove('dark');
  } else {
    root.classList.add('dark');
  }
}

export function initAppTheme(): AppThemeId {
  currentTheme = readStoredTheme();
  applyThemeToDom(currentTheme);
  return currentTheme;
}

export function getAppTheme(): AppThemeId {
  return currentTheme;
}

export function setAppTheme(themeId: AppThemeId): void {
  if (!VALID_THEME_IDS.has(themeId)) return;
  currentTheme = themeId;
  applyThemeToDom(themeId);
  try {
    window.localStorage.setItem(APP_THEME_STORAGE_KEY, themeId);
  } catch {
    // ignore storage errors
  }
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function useAppTheme(): [AppThemeId, (id: AppThemeId) => void] {
  const active = useSyncExternalStore(subscribe, getAppTheme, () => 'black' as AppThemeId);
  return [active, setAppTheme];
}
