import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Clock,
  Copy,
  Cpu,
  FolderOpen,
  HardDrive,
  Layers,
  Loader2,
  RefreshCw,
  Search,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import type {
  CleanupCategoryId,
  CleanupScanReport,
  DuplicateScanReport,
  SystemMemoryReport,
} from '../../shared/types';
import { formatBytes } from '../utils/format';

interface CleanupMemoryViewProps {
  homeDir: string;
  currentDir: string;
  showIcons: boolean;
  onNavigateFolder: (path: string) => void;
  onTrimRendererCaches: () => void;
  onNotify: (msg: string) => void;
}

type UtilityTab = 'storage' | 'duplicates' | 'memory';

const CATEGORY_COLORS: Record<CleanupCategoryId, string> = {
  'stale-builds': '#30d158',
  'dev-caches': '#0a84ff',
  'app-caches': '#5e5ce6',
  'unused-files': '#bf5af2',
  'temp-files': '#ffd60a',
  installers: '#ff9f0a',
  logs: '#64d2ff',
  trash: '#ff453a',
};

const CATEGORY_SHORT_LABELS: Record<CleanupCategoryId, string> = {
  'stale-builds': 'Stale Build',
  'dev-caches': 'Dev Cache',
  'app-caches': 'App Cache',
  'unused-files': 'Dormant',
  'temp-files': 'Temp / Zip',
  installers: 'Installer',
  logs: 'Log',
  trash: 'Trash',
};

function shortenHome(fullPath: string, homeDir: string): string {
  if (fullPath.startsWith(homeDir + '/')) {
    return '~/' + fullPath.slice(homeDir.length + 1);
  }
  return fullPath;
}

function formatDormancy(days: number): string {
  if (days <= 0) return 'Today';
  if (days === 1) return '1d ago';
  if (days < 30) return `${days}d ago`;
  if (days < 365) return `${Math.floor(days / 30)}mo unused`;
  return `${(days / 365).toFixed(1)}y unused`;
}

export const CleanupMemoryView: React.FC<CleanupMemoryViewProps> = ({
  homeDir,
  currentDir,
  showIcons,
  onNavigateFolder,
  onTrimRendererCaches,
  onNotify,
}) => {
  const [tab, setTab] = useState<UtilityTab>('storage');

  // Storage Cleanup state
  const [storageReport, setStorageReport] = useState<CleanupScanReport | null>(null);
  const [storageLoading, setStorageLoading] = useState(false);
  const [activeCategory, setActiveCategory] = useState<CleanupCategoryId | 'all'>('all');
  const [minDaysUnused, setMinDaysUnused] = useState<number>(0);
  const [minSizeMB, setMinSizeMB] = useState<number>(0);
  const [cleanupQuery, setCleanupQuery] = useState('');
  const [selectedPaths, setSelectedPaths] = useState<Set<string>>(new Set());
  const [cleaning, setCleaning] = useState(false);

  // Duplicates state
  const [dupRoot, setDupRoot] = useState<string>(() => `${homeDir}/Downloads`);
  const [dupReport, setDupReport] = useState<DuplicateScanReport | null>(null);
  const [dupLoading, setDupLoading] = useState(false);
  const [selectedDups, setSelectedDups] = useState<Set<string>>(new Set());

  // Memory state
  const [memReport, setMemReport] = useState<SystemMemoryReport | null>(null);
  const [memLoading, setMemLoading] = useState(false);
  const [purging, setPurging] = useState(false);

  const runStorageScan = useCallback(async () => {
    setStorageLoading(true);
    try {
      const report = await window.filesAPI.scanStorageCleanup();
      setStorageReport(report);
      setSelectedPaths(new Set());
    } finally {
      setStorageLoading(false);
    }
  }, []);

  const runDuplicateScan = useCallback(async (target: string) => {
    setDupRoot(target);
    setDupLoading(true);
    try {
      const report = await window.filesAPI.scanDuplicates(target);
      setDupReport(report);
      setSelectedDups(new Set());
    } finally {
      setDupLoading(false);
    }
  }, []);

  const refreshMemory = useCallback(async (showSpinner = false) => {
    if (showSpinner) setMemLoading(true);
    try {
      const report = await window.filesAPI.getSystemMemory();
      setMemReport(report);
    } finally {
      if (showSpinner) setMemLoading(false);
    }
  }, []);

  useEffect(() => {
    if (tab === 'storage' && !storageReport && !storageLoading) {
      runStorageScan();
    }
  }, [tab, storageReport, storageLoading, runStorageScan]);

  useEffect(() => {
    if (tab !== 'memory') return;
    refreshMemory(!memReport);
    const interval = setInterval(() => refreshMemory(false), 3000);
    return () => clearInterval(interval);
  }, [tab, refreshMemory]);

  const filteredStorageItems = useMemo(() => {
    if (!storageReport) return [];
    const q = cleanupQuery.trim().toLowerCase();
    const minBytes = minSizeMB * 1024 * 1024;
    return storageReport.items.filter((i) => {
      if (activeCategory !== 'all' && i.category !== activeCategory) return false;
      if (minDaysUnused > 0 && i.daysUnused < minDaysUnused) return false;
      if (minBytes > 0 && i.size < minBytes) return false;
      if (q && !i.name.toLowerCase().includes(q) && !i.path.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [storageReport, activeCategory, minDaysUnused, minSizeMB, cleanupQuery]);

  const applySmartPreset = (preset: 'safe-caches' | 'stale-builds' | 'silent-60') => {
    if (!storageReport) return;
    if (preset === 'safe-caches') {
      setActiveCategory('all');
      setMinDaysUnused(0);
      setMinSizeMB(0);
      setCleanupQuery('');
      const safeSet = new Set<CleanupCategoryId>(['dev-caches', 'app-caches', 'logs', 'temp-files']);
      const picks = storageReport.items.filter((i) => safeSet.has(i.category)).map((i) => i.path);
      setSelectedPaths(new Set(picks));
      onNotify(`Selected ${picks.length} safe cache, log & temp items`);
    } else if (preset === 'stale-builds') {
      setActiveCategory('stale-builds');
      setMinDaysUnused(0);
      setMinSizeMB(0);
      const picks = storageReport.items
        .filter((i) => i.category === 'stale-builds')
        .map((i) => i.path);
      setSelectedPaths(new Set(picks));
      onNotify(`Selected ${picks.length} reconstructible build/dependency folders`);
    } else if (preset === 'silent-60') {
      setActiveCategory('all');
      setMinDaysUnused(60);
      setMinSizeMB(25);
      onNotify('Showing silent files & folders untouched for 60+ days');
    }
  };

  const selectedBytes = useMemo(() => {
    if (!storageReport) return 0;
    return storageReport.items
      .filter((i) => selectedPaths.has(i.path))
      .reduce((sum, i) => sum + i.size, 0);
  }, [storageReport, selectedPaths]);

  const trashCategory = storageReport?.categories.find((c) => c.id === 'trash');

  const toggleSelectStorage = (p: string) => {
    setSelectedPaths((prev) => {
      const next = new Set(prev);
      if (next.has(p)) next.delete(p);
      else next.add(p);
      return next;
    });
  };

  const handleCleanSelected = async () => {
    const paths = Array.from(selectedPaths);
    if (paths.length === 0 || cleaning) return;
    setCleaning(true);
    try {
      // Cache items in Trash are removed permanently; everything else moves safely to Trash
      const res = await window.filesAPI.cleanItems(paths, false);
      onNotify(`Moved ${res.cleaned} item${res.cleaned === 1 ? '' : 's'} to Trash (${formatBytes(res.freedBytes)})`);
      await runStorageScan();
    } finally {
      setCleaning(false);
    }
  };

  const handleEmptyTrash = async () => {
    if (cleaning) return;
    setCleaning(true);
    try {
      const res = await window.filesAPI.emptyTrash();
      onNotify(`Emptied Trash — freed ${formatBytes(res.freedBytes)}`);
      await runStorageScan();
    } finally {
      setCleaning(false);
    }
  };

  const handleSelectAllDuplicates = () => {
    if (!dupReport) return;
    const next = new Set<string>();
    for (const group of dupReport.groups) {
      // Keep the oldest file (index 0), select the rest
      for (let i = 1; i < group.files.length; i++) {
        next.add(group.files[i].path);
      }
    }
    setSelectedDups(next);
  };

  const handleTrashDuplicates = async () => {
    const paths = Array.from(selectedDups);
    if (paths.length === 0 || cleaning) return;
    setCleaning(true);
    try {
      const res = await window.filesAPI.cleanItems(paths, false);
      onNotify(`Moved ${res.cleaned} duplicate${res.cleaned === 1 ? '' : 's'} to Trash (${formatBytes(res.freedBytes)})`);
      await runDuplicateScan(dupRoot);
    } finally {
      setCleaning(false);
    }
  };

  const handlePurgeAppMemory = async () => {
    if (purging) return;
    setPurging(true);
    try {
      onTrimRendererCaches();
      const res = await window.filesAPI.reclaimAppMemory();
      onNotify(`Cleared ${res.clearedIconEntries} cached icons and app caches`);
      await refreshMemory(false);
    } finally {
      setPurging(false);
    }
  };

  const handleQuitProcess = async (pid: number, name: string) => {
    const ok = await window.filesAPI.terminateProcess(pid);
    if (ok) {
      onNotify(`Sent quit signal to ${name}`);
      setTimeout(() => refreshMemory(false), 600);
    } else {
      onNotify(`Unable to quit ${name}`);
    }
  };

  return (
    <div className="utility-view">
      {/* Clean Native Segmented Header */}
      <div className="utility-header">
        <div className="utility-seg" role="tablist">
          <button
            className={`utility-seg-btn ${tab === 'storage' ? 'active' : ''}`}
            onClick={() => setTab('storage')}
            style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}
          >
            {showIcons && <HardDrive size={12.5} strokeWidth={1.75} />}
            Storage Cleanup
          </button>
          <button
            className={`utility-seg-btn ${tab === 'duplicates' ? 'active' : ''}`}
            onClick={() => setTab('duplicates')}
            style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}
          >
            {showIcons && <Copy size={12.5} strokeWidth={1.75} />}
            Duplicates
          </button>
          <button
            className={`utility-seg-btn ${tab === 'memory' ? 'active' : ''}`}
            onClick={() => setTab('memory')}
            style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}
          >
            {showIcons && <Cpu size={12.5} strokeWidth={1.75} />}
            Memory
          </button>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          {tab === 'storage' && (
            <>
              {trashCategory && trashCategory.totalSize > 0 && (
                <button className="mac-btn" disabled={cleaning} onClick={handleEmptyTrash}>
                  {showIcons && <Trash2 size={12} strokeWidth={1.75} />}
                  Empty Trash ({formatBytes(trashCategory.totalSize)})
                </button>
              )}
              <button className="mac-btn" disabled={storageLoading} onClick={runStorageScan}>
                {showIcons && <RefreshCw size={12} strokeWidth={1.75} />} Rescan
              </button>
              <button
                className="mac-btn primary"
                disabled={selectedPaths.size === 0 || cleaning}
                onClick={handleCleanSelected}
              >
                {showIcons && <Trash2 size={12} strokeWidth={1.75} />}
                {cleaning
                  ? 'Cleaning…'
                  : selectedPaths.size > 0
                  ? `Move to Trash (${formatBytes(selectedBytes)})`
                  : 'Move to Trash'}
              </button>
            </>
          )}

          {tab === 'duplicates' && (
            <>
              {dupReport && dupReport.groups.length > 0 && (
                <button className="mac-btn" onClick={handleSelectAllDuplicates}>
                  Select Duplicates
                </button>
              )}
              <button
                className="mac-btn primary"
                disabled={selectedDups.size === 0 || cleaning}
                onClick={handleTrashDuplicates}
              >
                Move {selectedDups.size || ''} to Trash
              </button>
            </>
          )}

          {tab === 'memory' && (
            <>
              <button className="mac-btn" onClick={() => refreshMemory(true)}>
                <RefreshCw size={12} /> Refresh
              </button>
              <button className="mac-btn primary" disabled={purging} onClick={handlePurgeAppMemory}>
                {purging ? 'Clearing…' : 'Purge App Caches'}
              </button>
            </>
          )}
        </div>
      </div>

      {/* Body */}
      <div className="utility-scroll">
        {tab === 'storage' && (
          <>
            {storageLoading && !storageReport ? (
              <div className="empty-state" style={{ padding: 64 }}>
                <Loader2 size={20} style={{ animation: 'spin 1s linear infinite' }} />
                <span>Scanning caches, installers, logs, and large files…</span>
              </div>
            ) : storageReport ? (
              <>
                <div className="utility-card">
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
                    <div>
                      <span style={{ fontSize: 22, fontWeight: 600, fontVariantNumeric: 'tabular-nums' }}>
                        {formatBytes(storageReport.totalReclaimable)}
                      </span>
                      <span style={{ marginLeft: 8, fontSize: 12.5, color: 'var(--text-secondary)' }}>
                        potentially reclaimable across {storageReport.items.length} items
                      </span>
                    </div>
                    <span style={{ fontSize: 11, color: 'var(--text-tertiary)' }}>
                      Scanned in {storageReport.elapsedMs} ms
                    </span>
                  </div>

                  {/* Stacked Category Bar */}
                  <div className="storage-bar-stack">
                    {storageReport.categories
                      .filter((c) => c.totalSize > 0)
                      .map((c) => {
                        const pct =
                          storageReport.totalReclaimable > 0
                            ? (c.totalSize / storageReport.totalReclaimable) * 100
                            : 0;
                        return (
                          <div
                            key={c.id}
                            title={`${c.title}: ${formatBytes(c.totalSize)}`}
                            style={{
                              width: `${Math.max(pct, 1.5)}%`,
                              background: CATEGORY_COLORS[c.id],
                            }}
                          />
                        );
                      })}
                  </div>

                  <div className="utility-legend">
                    {storageReport.categories.map((c) => (
                      <span key={c.id} className="utility-legend-item">
                        <span className="utility-dot" style={{ background: CATEGORY_COLORS[c.id] }} />
                        <span>{c.title}</span>
                        <span style={{ color: 'var(--text-primary)', fontWeight: 500, fontVariantNumeric: 'tabular-nums' }}>
                          {formatBytes(c.totalSize)}
                        </span>
                      </span>
                    ))}
                  </div>
                </div>

                {/* Smart Filter & Preset Bar */}
                <div
                  style={{
                    display: 'flex',
                    flexWrap: 'wrap',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 10,
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                    <button
                      className="mac-btn"
                      onClick={() => applySmartPreset('safe-caches')}
                      title="Select all rebuildable dev caches, app caches, logs, and temp files"
                    >
                      {showIcons && <Sparkles size={12} strokeWidth={1.75} />} Safe Quick Select
                    </button>
                    <button
                      className="mac-btn"
                      onClick={() => applySmartPreset('stale-builds')}
                      title="Focus & select reconstructible node_modules, target, .next, Pods folders"
                    >
                      {showIcons && <Layers size={12} strokeWidth={1.75} />} Stale Builds
                    </button>
                    <button
                      className={`mac-btn ${minDaysUnused === 60 ? 'primary' : ''}`}
                      onClick={() => applySmartPreset('silent-60')}
                      title="Show items untouched for 60+ days"
                    >
                      {showIcons && <Clock size={12} strokeWidth={1.75} />} Silent 60d+
                    </button>
                  </div>

                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                    {/* Unused Age Filter */}
                    <div className="utility-seg" title="Filter by untouched age">
                      {(
                        [
                          [0, 'Any age'],
                          [30, '30d+'],
                          [60, '60d+'],
                          [90, '90d+'],
                        ] as Array<[number, string]>
                      ).map(([days, label]) => (
                        <button
                          key={days}
                          className={`utility-seg-btn ${minDaysUnused === days ? 'active' : ''}`}
                          onClick={() => setMinDaysUnused(days)}
                        >
                          {label}
                        </button>
                      ))}
                    </div>

                    {/* Min Size Filter */}
                    <div className="utility-seg" title="Filter by minimum size">
                      {(
                        [
                          [0, 'Any'],
                          [50, '50MB+'],
                          [100, '100MB+'],
                          [500, '500MB+'],
                        ] as Array<[number, string]>
                      ).map(([mb, label]) => (
                        <button
                          key={mb}
                          className={`utility-seg-btn ${minSizeMB === mb ? 'active' : ''}`}
                          onClick={() => setMinSizeMB(mb)}
                        >
                          {label}
                        </button>
                      ))}
                    </div>

                    <div className="toolbar-search" style={{ width: 168 }}>
                      <Search size={12} style={{ color: 'var(--text-tertiary)', flexShrink: 0 }} />
                      <input
                        value={cleanupQuery}
                        onChange={(e) => setCleanupQuery(e.target.value)}
                        placeholder="Filter items…"
                      />
                      {cleanupQuery && (
                        <button
                          onClick={() => setCleanupQuery('')}
                          style={{ color: 'var(--text-tertiary)', display: 'inline-flex' }}
                        >
                          <X size={11} />
                        </button>
                      )}
                    </div>
                  </div>
                </div>

                {/* Category Filter Bar */}
                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                  <button
                    className={`mac-btn ${activeCategory === 'all' ? 'primary' : ''}`}
                    onClick={() => setActiveCategory('all')}
                  >
                    All ({storageReport.items.length})
                  </button>
                  {storageReport.categories
                    .filter((c) => c.itemCount > 0)
                    .map((c) => (
                      <button
                        key={c.id}
                        className={`mac-btn ${activeCategory === c.id ? 'primary' : ''}`}
                        onClick={() => setActiveCategory(c.id)}
                      >
                        {c.title} ({c.itemCount})
                      </button>
                    ))}
                </div>

                {/* Cleanup Items Table */}
                <div className="utility-table">
                  <div className="utility-table-header">
                    <input
                      type="checkbox"
                      aria-label="Select all visible items"
                      checked={
                        filteredStorageItems.filter((i) => i.category !== 'trash').length > 0 &&
                        filteredStorageItems
                          .filter((i) => i.category !== 'trash')
                          .every((i) => selectedPaths.has(i.path))
                      }
                      onChange={(e) => {
                        const selectable = filteredStorageItems.filter((i) => i.category !== 'trash');
                        setSelectedPaths((prev) => {
                          const next = new Set(prev);
                          if (e.target.checked) {
                            selectable.forEach((i) => next.add(i.path));
                          } else {
                            selectable.forEach((i) => next.delete(i.path));
                          }
                          return next;
                        });
                      }}
                    />
                    <span style={{ flex: 1 }}>Item</span>
                    <span style={{ width: 88 }}>Last Used</span>
                    <span style={{ width: 88 }}>Category</span>
                    <span style={{ width: 86, textAlign: 'right' }}>Size</span>
                    <span style={{ width: 34 }} />
                  </div>
                  {filteredStorageItems.length === 0 ? (
                    <div className="empty-state" style={{ padding: 32 }}>
                      <span>No items match the current filters.</span>
                    </div>
                  ) : (
                    filteredStorageItems.map((item) => {
                      const checked = selectedPaths.has(item.path);
                      return (
                        <div key={item.id} className="utility-table-row">
                          <input
                            type="checkbox"
                            checked={checked}
                            disabled={item.category === 'trash'}
                            onChange={() => toggleSelectStorage(item.path)}
                          />
                          <div style={{ flex: 1, minWidth: 0 }}>
                            <div
                              style={{
                                fontWeight: 500,
                                overflow: 'hidden',
                                textOverflow: 'ellipsis',
                                whiteSpace: 'nowrap',
                              }}
                            >
                              {item.name}
                            </div>
                            <div
                              style={{
                                fontSize: 11.5,
                                color: 'var(--text-secondary)',
                                overflow: 'hidden',
                                textOverflow: 'ellipsis',
                                whiteSpace: 'nowrap',
                              }}
                            >
                              {shortenHome(item.path, homeDir)}
                            </div>
                          </div>
                          <span
                            style={{
                              width: 88,
                              fontSize: 11.5,
                              color: item.daysUnused >= 60 ? '#ff9f0a' : 'var(--text-secondary)',
                              fontVariantNumeric: 'tabular-nums',
                            }}
                          >
                            {formatDormancy(item.daysUnused)}
                          </span>
                          <div style={{ width: 88 }}>
                            <span className="category-pill">{CATEGORY_SHORT_LABELS[item.category]}</span>
                          </div>
                          <span
                            style={{
                              width: 86,
                              textAlign: 'right',
                              fontWeight: 550,
                              fontVariantNumeric: 'tabular-nums',
                            }}
                          >
                            {formatBytes(item.size)}
                          </span>
                          <div style={{ width: 34, display: 'flex', justifyContent: 'flex-end' }}>
                            <button
                              className="toolbar-btn"
                              title="Show in Files"
                              onClick={() =>
                                onNavigateFolder(
                                  item.isDirectory
                                    ? item.path
                                    : item.path.slice(0, item.path.lastIndexOf('/'))
                                )
                              }
                            >
                              <FolderOpen size={14} />
                            </button>
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              </>
            ) : null}
          </>
        )}

        {tab === 'duplicates' && (
          <>
            <div className="utility-card">
              <div style={{ fontSize: 13, fontWeight: 600 }}>Find Exact Duplicate Files (SHA-256)</div>
              <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                Choose a folder to scan for byte-identical duplicates (100 KB and larger).
              </div>
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                {[
                  { label: 'Downloads', path: `${homeDir}/Downloads` },
                  { label: 'Documents', path: `${homeDir}/Documents` },
                  { label: 'Desktop', path: `${homeDir}/Desktop` },
                  { label: 'Pictures', path: `${homeDir}/Pictures` },
                  { label: 'Current Folder', path: currentDir },
                ].map((loc) => (
                  <button
                    key={loc.label}
                    className={`mac-btn ${dupRoot === loc.path && dupReport ? 'primary' : ''}`}
                    disabled={dupLoading}
                    onClick={() => runDuplicateScan(loc.path)}
                  >
                    {loc.label}
                  </button>
                ))}
              </div>
            </div>

            {dupLoading ? (
              <div className="empty-state" style={{ padding: 56 }}>
                <Loader2 size={20} style={{ animation: 'spin 1s linear infinite' }} />
                <span>Hashing candidate duplicates in {dupRoot}…</span>
              </div>
            ) : dupReport ? (
              dupReport.groups.length === 0 ? (
                <div className="empty-state" style={{ padding: 48 }}>
                  <strong style={{ color: 'var(--text-primary)' }}>No duplicates found</strong>
                  <span style={{ fontSize: 12 }}>
                    Scanned {dupReport.rootPath} in {dupReport.elapsedMs} ms
                  </span>
                </div>
              ) : (
                <>
                  <div style={{ fontSize: 12.5, color: 'var(--text-secondary)' }}>
                    Found <strong style={{ color: 'var(--text-primary)' }}>{dupReport.groups.length}</strong> duplicate
                    groups wasting{' '}
                    <strong style={{ color: 'var(--text-primary)' }}>
                      {formatBytes(dupReport.totalWastedBytes)}
                    </strong>
                    .
                  </div>
                  {dupReport.groups.map((group) => (
                    <div key={group.hash} className="utility-table">
                      <div className="utility-table-header" style={{ justifyContent: 'space-between' }}>
                        <span>
                          {group.files.length} identical copies · {formatBytes(group.size)} each
                        </span>
                        <span>{formatBytes(group.wastedBytes)} reclaimable</span>
                      </div>
                      {group.files.map((f, idx) => {
                        const checked = selectedDups.has(f.path);
                        return (
                          <div key={f.path} className="utility-table-row">
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() => {
                                setSelectedDups((prev) => {
                                  const next = new Set(prev);
                                  if (next.has(f.path)) next.delete(f.path);
                                  else next.add(f.path);
                                  return next;
                                });
                              }}
                            />
                            <div style={{ flex: 1, minWidth: 0 }}>
                              <div style={{ fontWeight: 500 }}>{f.name}</div>
                              <div
                                style={{
                                  fontSize: 11,
                                  color: 'var(--text-secondary)',
                                  overflow: 'hidden',
                                  textOverflow: 'ellipsis',
                                  whiteSpace: 'nowrap',
                                }}
                              >
                                {f.path}
                              </div>
                            </div>
                            {idx === 0 && (
                              <span
                                style={{
                                  fontSize: 11,
                                  color: 'var(--text-tertiary)',
                                  padding: '1px 6px',
                                  borderRadius: 4,
                                  background: 'var(--bg-control)',
                                }}
                              >
                                Original
                              </span>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  ))}
                </>
              )
            ) : (
              <div className="empty-state" style={{ padding: 48 }}>
                <span>Select a folder above to scan for duplicate files.</span>
              </div>
            )}
          </>
        )}

        {tab === 'memory' && (
          <>
            {memLoading && !memReport ? (
              <div className="empty-state" style={{ padding: 64 }}>
                <Loader2 size={20} style={{ animation: 'spin 1s linear infinite' }} />
                <span>Reading macOS memory statistics…</span>
              </div>
            ) : memReport ? (
              <>
                <div className="utility-card">
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <div>
                      <span style={{ fontSize: 22, fontWeight: 600, fontVariantNumeric: 'tabular-nums' }}>
                        {formatBytes(memReport.usedBytes)}
                      </span>
                      <span style={{ marginLeft: 8, fontSize: 13, color: 'var(--text-secondary)' }}>
                        of {formatBytes(memReport.totalBytes)} used
                      </span>
                    </div>
                    <span className={`pressure-badge ${memReport.pressure}`}>
                      Memory Pressure: {memReport.pressure.charAt(0).toUpperCase() + memReport.pressure.slice(1)}
                    </span>
                  </div>

                  {/* RAM Breakdown Bar */}
                  <div className="storage-bar-stack">
                    <div
                      title={`Active: ${formatBytes(memReport.activeBytes)}`}
                      style={{
                        width: `${(memReport.activeBytes / memReport.totalBytes) * 100}%`,
                        background: '#0a84ff',
                      }}
                    />
                    <div
                      title={`Wired: ${formatBytes(memReport.wiredBytes)}`}
                      style={{
                        width: `${(memReport.wiredBytes / memReport.totalBytes) * 100}%`,
                        background: '#ff9f0a',
                      }}
                    />
                    <div
                      title={`Compressed: ${formatBytes(memReport.compressedBytes)}`}
                      style={{
                        width: `${(memReport.compressedBytes / memReport.totalBytes) * 100}%`,
                        background: '#bf5af2',
                      }}
                    />
                    <div
                      title={`Cached: ${formatBytes(memReport.cachedBytes)}`}
                      style={{
                        width: `${Math.min(
                          35,
                          (memReport.cachedBytes / memReport.totalBytes) * 100
                        )}%`,
                        background: '#30d158',
                      }}
                    />
                  </div>

                  <div className="utility-metrics-row">
                    <div className="utility-metric">
                      <span className="utility-metric-label">Active</span>
                      <span className="utility-metric-value">{formatBytes(memReport.activeBytes)}</span>
                    </div>
                    <div className="utility-metric">
                      <span className="utility-metric-label">Wired</span>
                      <span className="utility-metric-value">{formatBytes(memReport.wiredBytes)}</span>
                    </div>
                    <div className="utility-metric">
                      <span className="utility-metric-label">Compressed</span>
                      <span className="utility-metric-value">{formatBytes(memReport.compressedBytes)}</span>
                    </div>
                    <div className="utility-metric">
                      <span className="utility-metric-label">Swap Used</span>
                      <span className="utility-metric-value">{formatBytes(memReport.swapUsedBytes)}</span>
                    </div>
                  </div>
                </div>

                {/* Files App Own Memory Hygiene */}
                <div
                  className="utility-card"
                  style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}
                >
                  <div>
                    <div style={{ fontSize: 13, fontWeight: 600 }}>Files App Memory</div>
                    <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 2 }}>
                      Using {formatBytes(memReport.appMemoryBytes)} · {memReport.iconCacheEntries} cached icons
                    </div>
                  </div>
                  <button className="mac-btn" disabled={purging} onClick={handlePurgeAppMemory}>
                    Purge App Caches
                  </button>
                </div>

                {/* Top Memory Processes */}
                <div className="utility-table">
                  <div className="utility-table-header">
                    <span style={{ flex: 1 }}>Process</span>
                    <span style={{ width: 72, textAlign: 'right' }}>PID</span>
                    <span style={{ width: 68, textAlign: 'right' }}>% RAM</span>
                    <span style={{ width: 96, textAlign: 'right' }}>Memory</span>
                    <span style={{ width: 68 }} />
                  </div>
                  {memReport.topProcesses.map((proc) => (
                    <div key={`${proc.name}-${proc.pid}`} className="utility-table-row">
                      <span
                        style={{
                          flex: 1,
                          fontWeight: 500,
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                          whiteSpace: 'nowrap',
                        }}
                      >
                        {proc.name}
                      </span>
                      <span
                        style={{
                          width: 72,
                          textAlign: 'right',
                          color: 'var(--text-tertiary)',
                          fontVariantNumeric: 'tabular-nums',
                        }}
                      >
                        {proc.pid}
                      </span>
                      <span
                        style={{
                          width: 68,
                          textAlign: 'right',
                          color: 'var(--text-secondary)',
                          fontVariantNumeric: 'tabular-nums',
                        }}
                      >
                        {proc.memPercent.toFixed(1)}%
                      </span>
                      <span
                        style={{
                          width: 96,
                          textAlign: 'right',
                          fontWeight: 500,
                          fontVariantNumeric: 'tabular-nums',
                        }}
                      >
                        {formatBytes(proc.rssBytes)}
                      </span>
                      <div style={{ width: 68, display: 'flex', justifyContent: 'flex-end' }}>
                        {proc.canTerminate ? (
                          <button
                            className="mac-btn"
                            style={{ height: 22, padding: '0 8px', fontSize: 11 }}
                            onClick={() => handleQuitProcess(proc.pid, proc.name)}
                            title={`Gracefully quit ${proc.name}`}
                          >
                            Quit
                          </button>
                        ) : (
                          <span style={{ fontSize: 11, color: 'var(--text-tertiary)' }}>System</span>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </>
            ) : null}
          </>
        )}
      </div>
    </div>
  );
};
