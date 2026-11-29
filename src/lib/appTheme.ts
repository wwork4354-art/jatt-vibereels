import { useSyncExternalStore } from 'react';

export type AppThemeId =
  | 'black'
  | 'green'
  | 'yellow'
  | 'blue'
  | 'white'
  | 'red'
  | 'sky'
  | 'purple'
  | 'custom';

export interface AppThemeOption {
  id: Exclude<AppThemeId, 'custom'>;
  label: string;
  swatchHex: string;
  ringHex: string;
  isLight?: boolean;
}

export interface WorldColorOption {
  name: string;
  hex: string;
}

// 8 Deep, Bold, Vivid Full-Strength Theme Presets
export const APP_THEME_OPTIONS: AppThemeOption[] = [
  { id: 'black', label: 'Black', swatchHex: '#000000', ringHex: '#ec4899' },
  { id: 'green', label: 'Green', swatchHex: '#04391C', ringHex: '#00E676' },
  { id: 'yellow', label: 'Yellow', swatchHex: '#FFEA00', ringHex: '#3D2C00', isLight: true },
  { id: 'blue', label: 'Blue', swatchHex: '#04153B', ringHex: '#0055FF' },
  { id: 'white', label: 'White', swatchHex: '#FFFFFF', ringHex: '#000000', isLight: true },
  { id: 'red', label: 'Red', swatchHex: '#3B0408', ringHex: '#E50914' },
  { id: 'sky', label: 'Sky', swatchHex: '#032B43', ringHex: '#00B0FF' },
  { id: 'purple', label: 'Purple', swatchHex: '#24043B', ringHex: '#9D00FF' },
];

// 24 Global World Color Swatches
export const WORLD_THEME_PALETTE: WorldColorOption[] = [
  { name: 'Gold', hex: '#FFD700' },
  { name: 'Orange', hex: '#FF6D00' },
  { name: 'Hot Pink', hex: '#FF1493' },
  { name: 'Magenta', hex: '#D500F9' },
  { name: 'Cyan', hex: '#00E5FF' },
  { name: 'Teal', hex: '#004D40' },
  { name: 'Lime', hex: '#76FF03' },
  { name: 'Indigo', hex: '#1A237E' },
  { name: 'Maroon', hex: '#4A0404' },
  { name: 'Navy', hex: '#020B26' },
  { name: 'Coral', hex: '#FF5252' },
  { name: 'Turquoise', hex: '#00BFA5' },
  { name: 'Brown', hex: '#3E2723' },
  { name: 'Silver', hex: '#CBD5E1' },
  { name: 'Emerald', hex: '#00C853' },
  { name: 'Crimson', hex: '#B71C1C' },
  { name: 'Cobalt', hex: '#0D47A1' },
  { name: 'Violet', hex: '#4A148C' },
  { name: 'Amber', hex: '#FFAB00' },
  { name: 'Rose', hex: '#880E4F' },
  { name: 'Mint', hex: '#00E676' },
  { name: 'Olive', hex: '#33691E' },
  { name: 'Slate', hex: '#1F2937' },
  { name: 'Peach', hex: '#FF8A65' },
];

const APP_THEME_STORAGE_KEY = 'jatt_vibereels_app_theme_v1';
const APP_CUSTOM_HEX_STORAGE_KEY = 'jatt_vibereels_custom_theme_hex_v1';
const VALID_THEME_IDS = new Set<AppThemeId>([
  ...APP_THEME_OPTIONS.map((t) => t.id),
  'custom',
]);

let currentTheme: AppThemeId = 'black';
let currentCustomHex = '#FF6D00';
const listeners = new Set<() => void>();

function normalizeHex(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (/^#[0-9a-fA-F]{6}$/.test(trimmed)) return trimmed.toUpperCase();
  if (/^#[0-9a-fA-F]{3}$/.test(trimmed)) {
    const r = trimmed[1];
    const g = trimmed[2];
    const b = trimmed[3];
    return `#${r}${r}${g}${g}${b}${b}`.toUpperCase();
  }
  return null;
}

function hexToRgb(hex: string): { r: number; g: number; b: number } {
  const clean = normalizeHex(hex) || '#000000';
  return {
    r: parseInt(clean.slice(1, 3), 16),
    g: parseInt(clean.slice(3, 5), 16),
    b: parseInt(clean.slice(5, 7), 16),
  };
}

function rgbToHex(r: number, g: number, b: number): string {
  const clamp = (n: number) => Math.max(0, Math.min(255, Math.round(n)));
  return `#${clamp(r).toString(16).padStart(2, '0')}${clamp(g)
    .toString(16)
    .padStart(2, '0')}${clamp(b).toString(16).padStart(2, '0')}`.toUpperCase();
}

function mixRgb(
  a: { r: number; g: number; b: number },
  b: { r: number; g: number; b: number },
  weightB: number
): string {
  const t = Math.max(0, Math.min(1, weightB));
  return rgbToHex(
    a.r * (1 - t) + b.r * t,
    a.g * (1 - t) + b.g * t,
    a.b * (1 - t) + b.b * t
  );
}

export function getRelativeLuminance(hex: string): number {
  const { r, g, b } = hexToRgb(hex);
  const toLinear = (c: number) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  };
  return 0.2126 * toLinear(r) + 0.7152 * toLinear(g) + 0.0722 * toLinear(b);
}

export function isLightHexColor(hex: string): boolean {
  return getRelativeLuminance(hex) > 0.36;
}

function clearCustomCssVars(root: HTMLElement): void {
  root.style.removeProperty('--jatt-bg');
  root.style.removeProperty('--jatt-surface');
  root.style.removeProperty('--jatt-border');
  root.style.removeProperty('--jatt-text');
  root.style.removeProperty('--jatt-muted');
  root.style.removeProperty('--jatt-accent');
}

function readStoredTheme(): { themeId: AppThemeId; customHex: string } {
  let themeId: AppThemeId = 'black';
  let customHex = '#FF6D00';
  try {
    if (typeof window !== 'undefined') {
      const raw = window.localStorage.getItem(APP_THEME_STORAGE_KEY);
      if (raw && VALID_THEME_IDS.has(raw as AppThemeId)) {
        themeId = raw as AppThemeId;
      }
      const savedHex = normalizeHex(window.localStorage.getItem(APP_CUSTOM_HEX_STORAGE_KEY));
      if (savedHex) {
        customHex = savedHex;
      }
    }
  } catch {
    // ignore storage errors
  }
  return { themeId, customHex };
}

function applyThemeToDom(themeId: AppThemeId, customHex: string): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  root.setAttribute('data-app-theme', themeId);

  if (themeId === 'custom') {
    const safeHex = normalizeHex(customHex) || '#FF6D00';
    const rgb = hexToRgb(safeHex);
    const light = isLightHexColor(safeHex);
    const surface = light
      ? mixRgb(rgb, { r: 0, g: 0, b: 0 }, 0.1)
      : mixRgb(rgb, { r: 255, g: 255, b: 255 }, 0.14);
    const border = light
      ? mixRgb(rgb, { r: 0, g: 0, b: 0 }, 0.28)
      : mixRgb(rgb, { r: 255, g: 255, b: 255 }, 0.26);
    const accent = light
      ? mixRgb(rgb, { r: 15, g: 23, b: 42 }, 0.68)
      : mixRgb(rgb, { r: 255, g: 255, b: 255 }, 0.45);

    root.style.setProperty('--jatt-bg', safeHex);
    root.style.setProperty('--jatt-surface', surface);
    root.style.setProperty('--jatt-border', border);
    root.style.setProperty('--jatt-text', light ? '#09090B' : '#FFFFFF');
    root.style.setProperty('--jatt-muted', light ? '#27272A' : '#E2E8F0');
    root.style.setProperty('--jatt-accent', accent);
    root.setAttribute('data-app-theme-light', light ? 'true' : 'false');

    if (light) {
      root.classList.remove('dark');
    } else {
      root.classList.add('dark');
    }
    return;
  }

  clearCustomCssVars(root);
  const preset = APP_THEME_OPTIONS.find((t) => t.id === themeId);
  const isLightPreset = Boolean(preset?.isLight);
  root.setAttribute('data-app-theme-light', isLightPreset ? 'true' : 'false');
  if (isLightPreset) {
    root.classList.remove('dark');
  } else {
    root.classList.add('dark');
  }
}

export function initAppTheme(): AppThemeId {
  const stored = readStoredTheme();
  currentTheme = stored.themeId;
  currentCustomHex = stored.customHex;
  applyThemeToDom(currentTheme, currentCustomHex);
  return currentTheme;
}

export function getAppTheme(): AppThemeId {
  return currentTheme;
}

export function getCustomThemeHex(): string {
  return currentCustomHex;
}

export function getActiveThemeSwatchHex(): string {
  if (currentTheme === 'custom') return currentCustomHex;
  return APP_THEME_OPTIONS.find((t) => t.id === currentTheme)?.swatchHex || '#000000';
}

export function setAppTheme(themeId: AppThemeId): void {
  if (!VALID_THEME_IDS.has(themeId)) return;
  currentTheme = themeId;
  applyThemeToDom(themeId, currentCustomHex);
  try {
    window.localStorage.setItem(APP_THEME_STORAGE_KEY, themeId);
  } catch {
    // ignore storage errors
  }
  listeners.forEach((listener) => listener());
}

export function setCustomAppThemeHex(hex: string): void {
  const safeHex = normalizeHex(hex);
  if (!safeHex) return;
  currentCustomHex = safeHex;
  currentTheme = 'custom';
  applyThemeToDom('custom', safeHex);
  try {
    window.localStorage.setItem(APP_THEME_STORAGE_KEY, 'custom');
    window.localStorage.setItem(APP_CUSTOM_HEX_STORAGE_KEY, safeHex);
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

export function useAppTheme(): [
  AppThemeId,
  (id: AppThemeId) => void,
  string,
  (hex: string) => void
] {
  const active = useSyncExternalStore(subscribe, getAppTheme, () => 'black' as AppThemeId);
  const customHex = useSyncExternalStore(
    subscribe,
    getCustomThemeHex,
    () => '#FF6D00'
  );
  return [active, setAppTheme, customHex, setCustomAppThemeHex];
}
