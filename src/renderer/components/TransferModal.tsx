import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  Clock,
  Copy,
  Folder,
  FolderInput,
  FolderPlus,
  Pin,
  Search,
  Star,
  X,
} from 'lucide-react';
import type { FileEntry, SidebarLocation } from '../../shared/types';
import { formatBytes, getFolderTitle } from '../utils/format';

export type TransferMode = 'move' | 'copy';

interface TransferModalProps {
  mode: TransferMode;
  entries: FileEntry[];
  homeDir: string;
  currentDir: string;
  otherPaneDir: string | null;
  favorites: SidebarLocation[];
  pinnedPaths: string[];
  recentDestinations: string[];
  subfolders: FileEntry[];
  onClose: () => void;
  onExecute: (mode: TransferMode, destinationDir: string, createIfMissing?: boolean) => Promise<void>;
}

interface DestOption {
  id: string;
  label: string;
  path: string;
  group: 'Suggested' | 'Favorites' | 'Recent' | 'Subfolders' | 'Path';
  icon: 'pane' | 'pin' | 'fav' | 'recent' | 'folder' | 'new';
  createIfMissing?: boolean;
}

function expandHome(p: string, homeDir: string): string {
  if (p === '~') return homeDir;
  if (p.startsWith('~/')) return `${homeDir}/${p.slice(2)}`;
  return p;
}

function shortenHome(p: string, homeDir: string): string {
  if (p === homeDir) return '~';
  if (p.startsWith(homeDir + '/')) return `~/${p.slice(homeDir.length + 1)}`;
  return p;
}

export const TransferModal: React.FC<TransferModalProps> = ({
  mode: initialMode,
  entries,
  homeDir,
  currentDir,
  otherPaneDir,
  favorites,
  pinnedPaths,
  recentDestinations,
  subfolders,
  onClose,
  onExecute,
}) => {
  const [mode, setMode] = useState<TransferMode>(initialMode);
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);
  const [pathSuggestions, setPathSuggestions] = useState<FileEntry[]>([]);
  const [busy, setBusy] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  // Live path autocomplete when typing an absolute or ~/ path
  useEffect(() => {
    const trimmed = query.trim();
    if (!trimmed.startsWith('/') && !trimmed.startsWith('~')) {
      setPathSuggestions([]);
      return;
    }
    const expanded = expandHome(trimmed, homeDir);
    const isDirPrefix = expanded.endsWith('/');
    const parentDir = isDirPrefix
      ? expanded.replace(/\/+$/, '') || '/'
      : expanded.slice(0, expanded.lastIndexOf('/')) || '/';
    const prefix = isDirPrefix ? '' : expanded.slice(expanded.lastIndexOf('/') + 1).toLowerCase();

    let cancelled = false;
    window.filesAPI
      .listDirectory(parentDir, false)
      .then((res) => {
        if (cancelled) return;
        const dirs = res.entries.filter(
          (e) => e.isDirectory && (!prefix || e.name.toLowerCase().includes(prefix))
        );
        setPathSuggestions(dirs.slice(0, 10));
      })
      .catch(() => {
        if (!cancelled) setPathSuggestions([]);
      });
    return () => {
      cancelled = true;
    };
  }, [query, homeDir]);

  const selectedPathSet = useMemo(() => new Set(entries.map((e) => e.path)), [entries]);

  const options = useMemo<DestOption[]>(() => {
    const list: DestOption[] = [];
    const seen = new Set<string>();
    const q = query.trim().toLowerCase();
    const isExplicitPath = q.startsWith('/') || q.startsWith('~');

    const pushOpt = (opt: DestOption) => {
      if (seen.has(opt.path) || selectedPathSet.has(opt.path)) return;
      seen.add(opt.path);
      list.push(opt);
    };

    if (isExplicitPath) {
      const expanded = expandHome(query.trim(), homeDir).replace(/\/+$/, '') || '/';
      for (const dir of pathSuggestions) {
        pushOpt({
          id: `path:${dir.path}`,
          label: dir.name,
          path: dir.path,
          group: 'Path',
          icon: 'folder',
        });
      }
      if (!seen.has(expanded)) {
        pushOpt({
          id: `create:${expanded}`,
          label: `Use / Create "${getFolderTitle(expanded)}"`,
          path: expanded,
          group: 'Path',
          icon: 'new',
          createIfMissing: true,
        });
      }
      return list;
    }

    // 1. Other Split Pane (instant transfer!)
    if (otherPaneDir && otherPaneDir !== currentDir) {
      if (!q || otherPaneDir.toLowerCase().includes(q) || 'split pane'.includes(q)) {
        pushOpt({
          id: `pane:${otherPaneDir}`,
          label: `${getFolderTitle(otherPaneDir)} (Other Split Pane)`,
          path: otherPaneDir,
          group: 'Suggested',
          icon: 'pane',
        });
      }
    }

    // 2. Recent Transfer Destinations
    for (const r of recentDestinations) {
      if (r === currentDir && mode === 'move') continue;
      if (!q || r.toLowerCase().includes(q) || getFolderTitle(r).toLowerCase().includes(q)) {
        pushOpt({
          id: `recent:${r}`,
          label: getFolderTitle(r),
          path: r,
          group: 'Recent',
          icon: 'recent',
        });
      }
    }

    // 3. Pinned Folders
    for (const p of pinnedPaths) {
      if (!q || p.toLowerCase().includes(q) || getFolderTitle(p).toLowerCase().includes(q)) {
        pushOpt({
          id: `pin:${p}`,
          label: getFolderTitle(p),
          path: p,
          group: 'Favorites',
          icon: 'pin',
        });
      }
    }

    // 4. Favorites
    for (const fav of favorites) {
      if (!q || fav.name.toLowerCase().includes(q) || fav.path.toLowerCase().includes(q)) {
        pushOpt({
          id: `fav:${fav.path}`,
          label: fav.name,
          path: fav.path,
          group: 'Favorites',
          icon: 'fav',
        });
      }
    }

    // 5. Subfolders of Current Directory
    for (const sub of subfolders) {
      if (!q || sub.name.toLowerCase().includes(q)) {
        pushOpt({
          id: `sub:${sub.path}`,
          label: sub.name,
          path: sub.path,
          group: 'Subfolders',
          icon: 'folder',
        });
      }
    }

    // 6. Quick "Create new subfolder here" when typing a simple folder name
    if (q && !q.includes('/') && !seen.has(`${currentDir}/${query.trim()}`)) {
      const target = `${currentDir === '/' ? '' : currentDir}/${query.trim()}`;
      pushOpt({
        id: `newsub:${target}`,
        label: `Create "${query.trim()}" in ${getFolderTitle(currentDir)}`,
        path: target,
        group: 'Path',
        icon: 'new',
        createIfMissing: true,
      });
    }

    return list;
  }, [
    query,
    homeDir,
    currentDir,
    otherPaneDir,
    favorites,
    pinnedPaths,
    recentDestinations,
    subfolders,
    pathSuggestions,
    selectedPathSet,
    mode,
  ]);

  useEffect(() => {
    setActiveIndex(0);
  }, [query, mode, options.length]);

  const handleSelect = async (opt: DestOption) => {
    if (busy) return;
    setBusy(true);
    try {
      await onExecute(mode, opt.path, opt.createIfMissing);
      onClose();
    } finally {
      setBusy(false);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      onClose();
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActiveIndex((prev) => (options.length ? (prev + 1) % options.length : 0));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveIndex((prev) => (options.length ? (prev - 1 + options.length) % options.length : 0));
    } else if (e.key === 'Tab') {
      e.preventDefault();
      setMode((m) => (m === 'move' ? 'copy' : 'move'));
    } else if (e.key === 'Enter' && options[activeIndex]) {
      e.preventDefault();
      handleSelect(options[activeIndex]);
    }
  };

  const totalBytes = entries.reduce((sum, e) => sum + (e.isDirectory ? 0 : e.size), 0);

  const renderIcon = (icon: DestOption['icon']) => {
    const props = { size: 14, strokeWidth: 1.75 };
    switch (icon) {
      case 'pane':
        return <ArrowRight {...props} />;
      case 'pin':
        return <Pin {...props} />;
      case 'fav':
        return <Star {...props} />;
      case 'recent':
        return <Clock {...props} />;
      case 'new':
        return <FolderPlus {...props} />;
      default:
        return <Folder {...props} />;
    }
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card" style={{ width: 580 }} onClick={(e) => e.stopPropagation()} onKeyDown={handleKeyDown}>
        {/* Header with Move / Copy Segmented Switch */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            padding: '12px 16px',
            borderBottom: '1px solid var(--border-separator)',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <div className="utility-seg">
              <button
                className={`utility-seg-btn ${mode === 'move' ? 'active' : ''}`}
                onClick={() => setMode('move')}
                style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}
              >
                <FolderInput size={12.5} /> Move To
              </button>
              <button
                className={`utility-seg-btn ${mode === 'copy' ? 'active' : ''}`}
                onClick={() => setMode('copy')}
                style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}
              >
                <Copy size={12.5} /> Copy To
              </button>
            </div>
            <span style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
              {entries.length === 1 ? entries[0].name : `${entries.length} items`}
              {totalBytes > 0 ? ` · ${formatBytes(totalBytes)}` : ''}
            </span>
          </div>
          <button className="toolbar-btn" onClick={onClose}>
            <X size={15} />
          </button>
        </div>

        {/* Search / Path Input */}
        <div className="palette-input-row">
          <Search size={16} style={{ color: 'var(--text-secondary)', flexShrink: 0 }} />
          <input
            ref={inputRef}
            className="palette-input"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Pick a folder, type a path (~/Documents/…), or type a new folder name…"
          />
          <span className="kbd">Tab</span>
        </div>

        {/* Destination List */}
        <div className="palette-list">
          {options.length === 0 ? (
            <div className="empty-state" style={{ padding: 28 }}>
              <span>Type a folder name or path like ~/Downloads</span>
            </div>
          ) : (
            options.map((opt, idx) => {
              const isActive = idx === activeIndex;
              const prevGroup = idx > 0 ? options[idx - 1].group : null;
              const showGroup = opt.group !== prevGroup;

              return (
                <React.Fragment key={opt.id}>
                  {showGroup && <div className="palette-group-label">{opt.group}</div>}
                  <button
                    className={`palette-item ${isActive ? 'active' : ''}`}
                    onMouseEnter={() => setActiveIndex(idx)}
                    onClick={() => handleSelect(opt)}
                    disabled={busy}
                  >
                    <div className="palette-item-left" style={{ flex: 1 }}>
                      <span style={{ display: 'inline-flex', opacity: 0.85, flexShrink: 0 }}>
                        {renderIcon(opt.icon)}
                      </span>
                      <div style={{ minWidth: 0 }}>
                        <div className="palette-item-title">{opt.label}</div>
                        <div className="palette-item-sub">{shortenHome(opt.path, homeDir)}</div>
                      </div>
                    </div>
                    {isActive && (
                      <span className="kbd">{mode === 'move' ? '↵ Move' : '↵ Copy'}</span>
                    )}
                  </button>
                </React.Fragment>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
};
