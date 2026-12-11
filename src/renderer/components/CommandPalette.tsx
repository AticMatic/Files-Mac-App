import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Command, Folder, Search } from 'lucide-react';
import type { FileEntry, SidebarLocation } from '../../shared/types';
import { FileIcon } from './FileIcon';

export interface PaletteCommand {
  id: string;
  label: string;
  subtitle?: string;
  shortcut?: string;
  run: () => void;
}

interface CommandPaletteProps {
  commands: PaletteCommand[];
  favorites: SidebarLocation[];
  currentDir: string;
  showHidden: boolean;
  onNavigate: (path: string) => void;
  onOpenFile: (entry: FileEntry) => void;
  onClose: () => void;
}

type PaletteRow =
  | { kind: 'command'; id: string; command: PaletteCommand }
  | { kind: 'location'; id: string; location: SidebarLocation }
  | { kind: 'file'; id: string; entry: FileEntry };

export const CommandPalette: React.FC<CommandPaletteProps> = ({
  commands,
  favorites,
  currentDir,
  showHidden,
  onNavigate,
  onOpenFile,
  onClose,
}) => {
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);
  const [fileResults, setFileResults] = useState<FileEntry[]>([]);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  useEffect(() => {
    const trimmed = query.trim();
    if (trimmed.length < 2) {
      setFileResults([]);
      return;
    }
    let cancelled = false;
    const timer = setTimeout(() => {
      window.filesAPI
        .searchInDirectory(currentDir, trimmed, showHidden)
        .then((res) => {
          if (!cancelled) setFileResults(res.slice(0, 12));
        })
        .catch(() => {
          if (!cancelled) setFileResults([]);
        });
    }, 120);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [query, currentDir, showHidden]);

  const rows = useMemo<PaletteRow[]>(() => {
    const q = query.trim().toLowerCase();
    const list: PaletteRow[] = [];

    const matchedCommands = q
      ? commands.filter(
          (c) =>
            c.label.toLowerCase().includes(q) ||
            (c.subtitle && c.subtitle.toLowerCase().includes(q))
        )
      : commands;

    for (const c of matchedCommands) {
      list.push({ kind: 'command', id: `cmd:${c.id}`, command: c });
    }

    const matchedFavs = q
      ? favorites.filter(
          (f) => f.name.toLowerCase().includes(q) || f.path.toLowerCase().includes(q)
        )
      : favorites;

    for (const loc of matchedFavs) {
      list.push({ kind: 'location', id: `loc:${loc.path}`, location: loc });
    }

    for (const entry of fileResults) {
      list.push({ kind: 'file', id: `file:${entry.path}`, entry });
    }

    return list;
  }, [commands, favorites, fileResults, query]);

  useEffect(() => {
    setActiveIndex(0);
  }, [query, fileResults.length]);

  const executeRow = (row: PaletteRow) => {
    onClose();
    if (row.kind === 'command') {
      row.command.run();
    } else if (row.kind === 'location') {
      onNavigate(row.location.path);
    } else {
      onOpenFile(row.entry);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      onClose();
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActiveIndex((prev) => (rows.length ? (prev + 1) % rows.length : 0));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveIndex((prev) => (rows.length ? (prev - 1 + rows.length) % rows.length : 0));
    } else if (e.key === 'Enter' && rows[activeIndex]) {
      e.preventDefault();
      executeRow(rows[activeIndex]);
    }
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card" onClick={(e) => e.stopPropagation()} onKeyDown={handleKeyDown}>
        <div className="palette-input-row">
          <Search size={17} style={{ color: 'var(--text-secondary)', flexShrink: 0 }} />
          <input
            ref={inputRef}
            className="palette-input"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Type a command, jump to a folder, or search files…"
          />
          <span className="kbd">ESC</span>
        </div>

        <div className="palette-list">
          {rows.length === 0 ? (
            <div className="empty-state" style={{ padding: 28 }}>
              <span>No commands or files found</span>
            </div>
          ) : (
            rows.map((row, idx) => {
              const isActive = idx === activeIndex;
              const prevKind = idx > 0 ? rows[idx - 1].kind : null;
              const showHeader = row.kind !== prevKind;
              const headerText =
                row.kind === 'command'
                  ? 'Commands'
                  : row.kind === 'location'
                  ? 'Quick Jump'
                  : 'Files in Current Folder';

              return (
                <React.Fragment key={row.id}>
                  {showHeader && <div className="palette-group-label">{headerText}</div>}
                  <button
                    className={`palette-item ${isActive ? 'active' : ''}`}
                    onMouseEnter={() => setActiveIndex(idx)}
                    onClick={() => executeRow(row)}
                  >
                    <div className="palette-item-left">
                      {row.kind === 'command' && (
                        <Command size={15} style={{ color: 'var(--accent)', flexShrink: 0 }} />
                      )}
                      {row.kind === 'location' && (
                        <Folder size={15} style={{ color: 'var(--folder-color)', flexShrink: 0 }} />
                      )}
                      {row.kind === 'file' && (
                        <FileIcon
                          category={row.entry.category}
                          filePath={row.entry.path}
                          extension={row.entry.extension}
                          isDirectory={row.entry.isDirectory}
                          size={16}
                        />
                      )}
                      <div style={{ minWidth: 0 }}>
                        <div className="palette-item-title">
                          {row.kind === 'command'
                            ? row.command.label
                            : row.kind === 'location'
                            ? row.location.name
                            : row.entry.name}
                        </div>
                        {row.kind === 'command' && row.command.subtitle && (
                          <div className="palette-item-sub">{row.command.subtitle}</div>
                        )}
                        {row.kind === 'location' && (
                          <div className="palette-item-sub">{row.location.path}</div>
                        )}
                        {row.kind === 'file' && (
                          <div className="palette-item-sub">{row.entry.path}</div>
                        )}
                      </div>
                    </div>
                    {row.kind === 'command' && row.command.shortcut && (
                      <span className="kbd">{row.command.shortcut}</span>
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
