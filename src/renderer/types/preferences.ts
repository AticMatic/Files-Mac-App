import type { ThemeMode } from '../../shared/types';

export type AccentPresetId =
  | 'system'
  | 'blue'
  | 'purple'
  | 'pink'
  | 'red'
  | 'orange'
  | 'green'
  | 'graphite';
export type RowDensity = 'compact' | 'comfortable' | 'spacious' | 'xl' | '2xl';
export type GridSize = 'small' | 'medium' | 'large' | 'xl' | '2xl';
export type FontSizePx = 12 | 13 | 14 | 16 | 18;
export type SidebarWidthPreset = 'compact' | 'default' | 'wide' | 'xl' | '2xl';

export interface UserPreferences {
  theme: ThemeMode;
  accent: AccentPresetId;
  rowDensity: RowDensity;
  gridSize: GridSize;
  fontSize: FontSizePx;
  sidebarWidth: SidebarWidthPreset;
  showPathBar: boolean;
  showStatusBar: boolean;
  alternatingRows: boolean;
  foldersFirst: boolean;
  calculateFolderSizes: boolean;
  enableAnimations: boolean;
  showMenuIcons: boolean;
  autoCheckUpdates: boolean;
}

export const ACCENT_PRESETS: Record<
  Exclude<AccentPresetId, 'system'>,
  { label: string; dark: string; light: string; selectedDark: string; selectedLight: string }
> = {
  blue: {
    label: 'Blue',
    dark: '#0a84ff',
    light: '#007aff',
    selectedDark: '#0a60ff',
    selectedLight: '#0063e1',
  },
  purple: {
    label: 'Purple',
    dark: '#bf5af2',
    light: '#af52de',
    selectedDark: '#9a3fd1',
    selectedLight: '#8e3cc2',
  },
  pink: {
    label: 'Pink',
    dark: '#ff375f',
    light: '#ff2d55',
    selectedDark: '#d92b4f',
    selectedLight: '#d92248',
  },
  red: {
    label: 'Red',
    dark: '#ff453a',
    light: '#ff3b30',
    selectedDark: '#d9372e',
    selectedLight: '#d62f26',
  },
  orange: {
    label: 'Orange',
    dark: '#ff9f0a',
    light: '#ff9500',
    selectedDark: '#d68200',
    selectedLight: '#cc7700',
  },
  green: {
    label: 'Green',
    dark: '#30d158',
    light: '#28cd41',
    selectedDark: '#23a645',
    selectedLight: '#1f9e36',
  },
  graphite: {
    label: 'Graphite',
    dark: '#8e8e93',
    light: '#636366',
    selectedDark: '#636366',
    selectedLight: '#555558',
  },
};

export const DEFAULT_PREFERENCES: UserPreferences = {
  theme: 'system',
  accent: 'system',
  rowDensity: 'comfortable',
  gridSize: 'medium',
  fontSize: 13,
  sidebarWidth: 'default',
  showPathBar: true,
  showStatusBar: true,
  alternatingRows: true,
  foldersFirst: true,
  calculateFolderSizes: true,
  enableAnimations: true,
  showMenuIcons: true,
  autoCheckUpdates: true,
};

const STORAGE_KEY = 'files:preferences:v1';

export function loadPreferences(): UserPreferences {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_PREFERENCES;
    return { ...DEFAULT_PREFERENCES, ...JSON.parse(raw) };
  } catch {
    return DEFAULT_PREFERENCES;
  }
}

export function savePreferences(prefs: UserPreferences): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(prefs));
  } catch {
    // ignore
  }
}
