import React from 'react';
import { RotateCcw, X } from 'lucide-react';
import type { ThemeMode } from '../../shared/types';
import {
  ACCENT_PRESETS,
  DEFAULT_PREFERENCES,
  type AccentPresetId,
  type FontSizePx,
  type GridSize,
  type RowDensity,
  type SidebarWidthPreset,
  type UserPreferences,
} from '../types/preferences';

interface SettingsModalProps {
  preferences: UserPreferences;
  systemAccent: string;
  appVersion: string;
  showHidden: boolean;
  updateAvailableVersion: string | null;
  onCheckForUpdates: () => void;
  onChange: (next: UserPreferences) => void;
  onToggleHidden: (val: boolean) => void;
  onClose: () => void;
}

export const SettingsModal: React.FC<SettingsModalProps> = ({
  preferences,
  systemAccent,
  appVersion,
  showHidden,
  updateAvailableVersion,
  onCheckForUpdates,
  onChange,
  onToggleHidden,
  onClose,
}) => {
  const update = <K extends keyof UserPreferences>(key: K, value: UserPreferences[K]) => {
    onChange({ ...preferences, [key]: value });
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card" style={{ width: 520 }} onClick={(e) => e.stopPropagation()}>
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            padding: '13px 16px',
            borderBottom: '1px solid var(--border-separator)',
          }}
        >
          <strong style={{ fontSize: 14 }}>Settings & Customization</strong>
          <button className="toolbar-btn" onClick={onClose} aria-label="Close settings">
            <X size={15} />
          </button>
        </div>

        <div className="settings-body">
          {/* Appearance Section */}
          <div className="settings-section">
            <div className="settings-section-title">Appearance</div>
            <div className="settings-group">
              <div className="settings-row">
                <span className="settings-label">Theme</span>
                <div className="utility-seg">
                  {(
                    [
                      ['system', 'System'],
                      ['light', 'Light'],
                      ['dark', 'Dark'],
                    ] as Array<[ThemeMode, string]>
                  ).map(([mode, label]) => (
                    <button
                      key={mode}
                      className={`utility-seg-btn ${preferences.theme === mode ? 'active' : ''}`}
                      onClick={() => update('theme', mode)}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="settings-row">
                <span className="settings-label">Accent Color</span>
                <div className="accent-swatches">
                  <button
                    className={`accent-swatch ${preferences.accent === 'system' ? 'selected' : ''}`}
                    style={{
                      background: `conic-gradient(from 0deg, ${systemAccent}, #5e5ce6, #ff375f, #ff9f0a, #30d158, ${systemAccent})`,
                    }}
                    title="Match macOS System Accent"
                    aria-label="System Accent"
                    onClick={() => update('accent', 'system')}
                  />
                  {(Object.keys(ACCENT_PRESETS) as Array<Exclude<AccentPresetId, 'system'>>).map(
                    (id) => {
                      const preset = ACCENT_PRESETS[id];
                      const selected = preferences.accent === id;
                      return (
                        <button
                          key={id}
                          className={`accent-swatch ${selected ? 'selected' : ''}`}
                          style={{ background: preset.dark }}
                          title={preset.label}
                          aria-label={preset.label}
                          onClick={() => update('accent', id)}
                        />
                      );
                    }
                  )}
                </div>
              </div>

              <div className="settings-row">
                <span className="settings-label">Text Size</span>
                <div className="utility-seg">
                  {(
                    [
                      [12, 'S'],
                      [13, 'M'],
                      [14, 'L'],
                      [16, 'XL'],
                      [18, '2XL'],
                    ] as Array<[FontSizePx, string]>
                  ).map(([sz, label]) => (
                    <button
                      key={sz}
                      className={`utility-seg-btn ${preferences.fontSize === sz ? 'active' : ''}`}
                      onClick={() => update('fontSize', sz)}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>

          {/* Layout & Density */}
          <div className="settings-section">
            <div className="settings-section-title">Layout & Density</div>
            <div className="settings-group">
              <div className="settings-row">
                <span className="settings-label">List Row Height</span>
                <div className="utility-seg">
                  {(
                    [
                      ['compact', 'S'],
                      ['comfortable', 'M'],
                      ['spacious', 'L'],
                      ['xl', 'XL'],
                      ['2xl', '2XL'],
                    ] as Array<[RowDensity, string]>
                  ).map(([d, label]) => (
                    <button
                      key={d}
                      className={`utility-seg-btn ${preferences.rowDensity === d ? 'active' : ''}`}
                      onClick={() => update('rowDensity', d)}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="settings-row">
                <span className="settings-label">Grid Icon Size</span>
                <div className="utility-seg">
                  {(
                    [
                      ['small', 'S'],
                      ['medium', 'M'],
                      ['large', 'L'],
                      ['xl', 'XL'],
                      ['2xl', '2XL'],
                    ] as Array<[GridSize, string]>
                  ).map(([sz, label]) => (
                    <button
                      key={sz}
                      className={`utility-seg-btn ${preferences.gridSize === sz ? 'active' : ''}`}
                      onClick={() => update('gridSize', sz)}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="settings-row">
                <span className="settings-label">Sidebar Width</span>
                <div className="utility-seg">
                  {(
                    [
                      ['compact', 'S'],
                      ['default', 'M'],
                      ['wide', 'L'],
                      ['xl', 'XL'],
                      ['2xl', '2XL'],
                    ] as Array<[SidebarWidthPreset, string]>
                  ).map(([w, label]) => (
                    <button
                      key={w}
                      className={`utility-seg-btn ${preferences.sidebarWidth === w ? 'active' : ''}`}
                      onClick={() => update('sidebarWidth', w)}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>

          {/* Behavior & Interface */}
          <div className="settings-section">
            <div className="settings-section-title">Interface</div>
            <div className="settings-group">
              <label className="settings-row" style={{ cursor: 'pointer' }}>
                <span className="settings-label">Show Path Bar</span>
                <input
                  type="checkbox"
                  className="mac-switch"
                  checked={preferences.showPathBar}
                  onChange={(e) => update('showPathBar', e.target.checked)}
                />
              </label>

              <label className="settings-row" style={{ cursor: 'pointer' }}>
                <span className="settings-label">Show Status Bar</span>
                <input
                  type="checkbox"
                  className="mac-switch"
                  checked={preferences.showStatusBar}
                  onChange={(e) => update('showStatusBar', e.target.checked)}
                />
              </label>

              <label className="settings-row" style={{ cursor: 'pointer' }}>
                <span className="settings-label">Alternating Row Stripes</span>
                <input
                  type="checkbox"
                  className="mac-switch"
                  checked={preferences.alternatingRows}
                  onChange={(e) => update('alternatingRows', e.target.checked)}
                />
              </label>

              <label className="settings-row" style={{ cursor: 'pointer' }}>
                <span className="settings-label">Keep Folders on Top</span>
                <input
                  type="checkbox"
                  className="mac-switch"
                  checked={preferences.foldersFirst}
                  onChange={(e) => update('foldersFirst', e.target.checked)}
                />
              </label>

              <label className="settings-row" style={{ cursor: 'pointer' }}>
                <span className="settings-label">Show Icons in Menus & Actions</span>
                <input
                  type="checkbox"
                  className="mac-switch"
                  checked={preferences.showMenuIcons}
                  onChange={(e) => update('showMenuIcons', e.target.checked)}
                />
              </label>

              <label className="settings-row" style={{ cursor: 'pointer' }}>
                <span className="settings-label">Animations & Transitions</span>
                <input
                  type="checkbox"
                  className="mac-switch"
                  checked={preferences.enableAnimations}
                  onChange={(e) => update('enableAnimations', e.target.checked)}
                />
              </label>

              <label className="settings-row" style={{ cursor: 'pointer' }}>
                <span className="settings-label">Calculate All Folder Sizes</span>
                <input
                  type="checkbox"
                  className="mac-switch"
                  checked={preferences.calculateFolderSizes}
                  onChange={(e) => update('calculateFolderSizes', e.target.checked)}
                />
              </label>

              <label className="settings-row" style={{ cursor: 'pointer' }}>
                <span className="settings-label">Show Hidden Dotfiles (⌘⇧.)</span>
                <input
                  type="checkbox"
                  className="mac-switch"
                  checked={showHidden}
                  onChange={(e) => onToggleHidden(e.target.checked)}
                />
              </label>
            </div>
          </div>

          {/* Software Updates */}
          <div className="settings-section">
            <div className="settings-section-title">Software Updates</div>
            <div className="settings-group">
              <div className="settings-row">
                <div>
                  <div className="settings-label">Files v{appVersion}</div>
                  <div style={{ fontSize: 11, color: 'var(--text-secondary)', marginTop: 1 }}>
                    {updateAvailableVersion
                      ? `Update available: v${updateAvailableVersion}`
                      : 'Check GitHub Releases for new versions'}
                  </div>
                </div>
                <button
                  className={`mac-btn ${updateAvailableVersion ? 'primary' : ''}`}
                  onClick={onCheckForUpdates}
                >
                  {updateAvailableVersion ? `Update to v${updateAvailableVersion}` : 'Check Now'}
                </button>
              </div>
              <label className="settings-row" style={{ cursor: 'pointer' }}>
                <span className="settings-label">Automatically check for updates on launch</span>
                <input
                  type="checkbox"
                  className="mac-switch"
                  checked={preferences.autoCheckUpdates}
                  onChange={(e) => update('autoCheckUpdates', e.target.checked)}
                />
              </label>
            </div>
          </div>
        </div>

        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            padding: '11px 16px',
            borderTop: '1px solid var(--border-separator)',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <button
              className="mac-btn"
              onClick={() => onChange(DEFAULT_PREFERENCES)}
              title="Reset all preferences to defaults"
            >
              <RotateCcw size={12} /> Reset Defaults
            </button>
            <span style={{ fontSize: 11, color: 'var(--text-tertiary)' }}>
              Files v{appVersion} · by Aticmatic
            </span>
          </div>
          <button className="mac-btn primary" onClick={onClose}>
            Done
          </button>
        </div>
      </div>
    </div>
  );
};
