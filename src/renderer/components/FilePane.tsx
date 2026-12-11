import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ChevronDown, ChevronRight, ChevronUp } from 'lucide-react';
import type {
  DirectoryListing,
  FileEntry,
  SortDirection,
  SortField,
  ViewMode,
} from '../../shared/types';
import { formatBytes, formatDate, getFolderTitle, getPathSegments, sortEntries } from '../utils/format';
import { FileIcon } from './FileIcon';

export interface PaneState {
  id: string;
  path: string;
  history: string[];
  historyIndex: number;
  selectedPaths: string[];
  viewMode: ViewMode;
  sortField: SortField;
  sortDirection: SortDirection;
  filter: string;
}

interface FilePaneProps {
  pane: PaneState;
  listing: DirectoryListing | null;
  loading: boolean;
  error: string | null;
  isActive: boolean;
  isSplit: boolean;
  showHidden: boolean;
  showPathBar: boolean;
  alternatingRows: boolean;
  foldersFirst: boolean;
  calculateFolderSizes: boolean;
  folderSizes: Record<string, number>;
  gridIconPx: number;
  listIconPx: number;
  deepSearchActive: boolean;
  deepSearchResults: FileEntry[] | null;
  deepSearchLoading: boolean;
  onEnableDeepSearch: () => void;
  onExitDeepSearch: () => void;
  renamingPath: string | null;
  onFocus: () => void;
  onNavigate: (path: string) => void;
  onRefresh: () => void;
  onSelect: (paths: string[]) => void;
  onOpenEntry: (entry: FileEntry) => void;
  onChangeSort: (field: SortField) => void;
  onStartRename: (path: string | null) => void;
  onCommitRename: (oldPath: string, newName: string) => void;
  onContextMenu: (e: React.MouseEvent, entry: FileEntry | null) => void;
  onDropFiles: (sourcePaths: string[], destinationDir: string, isCopy: boolean) => void;
}

export const FilePane: React.FC<FilePaneProps> = ({
  pane,
  listing,
  loading,
  error,
  isActive,
  isSplit,
  showHidden,
  showPathBar,
  alternatingRows,
  foldersFirst,
  calculateFolderSizes,
  folderSizes,
  gridIconPx,
  listIconPx,
  deepSearchActive,
  deepSearchResults,
  deepSearchLoading,
  onEnableDeepSearch,
  onExitDeepSearch,
  renamingPath,
  onFocus,
  onNavigate,
  onRefresh,
  onSelect,
  onOpenEntry,
  onChangeSort,
  onStartRename,
  onCommitRename,
  onContextMenu,
  onDropFiles,
}) => {
  const [renameDraft, setRenameDraft] = useState('');
  const [dropTargetPath, setDropTargetPath] = useState<string | null>(null);
  const [millerColumns, setMillerColumns] = useState<Array<{ path: string; entries: FileEntry[] }>>([]);
  const renameInputRef = useRef<HTMLInputElement>(null);
  const listContainerRef = useRef<HTMLDivElement>(null);

  // Scroll newly selected item into view (for arrow keys & type-to-select)
  useEffect(() => {
    if (!isActive || pane.selectedPaths.length === 0) return;
    const container = listContainerRef.current;
    if (!container) return;
    const lastSelected = pane.selectedPaths[pane.selectedPaths.length - 1];
    const el = container.querySelector(`[data-entry-path="${CSS.escape(lastSelected)}"]`);
    if (el) {
      el.scrollIntoView({ block: 'nearest' });
    }
  }, [pane.selectedPaths, isActive]);

  useEffect(() => {
    if (renamingPath) {
      const target = listing?.entries.find((e) => e.path === renamingPath);
      if (target) {
        setRenameDraft(target.name);
        setTimeout(() => {
          renameInputRef.current?.focus();
          const dotIdx = target.isDirectory ? -1 : target.name.lastIndexOf('.');
          if (dotIdx > 0) {
            renameInputRef.current?.setSelectionRange(0, dotIdx);
          } else {
            renameInputRef.current?.select();
          }
        }, 0);
      }
    }
  }, [renamingPath, listing]);

  const showingDeepResults = deepSearchActive && pane.filter.trim().length > 0;

  const sortedEntries = useMemo(() => {
    const source = showingDeepResults ? deepSearchResults || [] : listing?.entries || [];
    const q = pane.filter.trim().toLowerCase();
    const filtered =
      !showingDeepResults && q
        ? source.filter((e) => e.name.toLowerCase().includes(q))
        : source;
    const withFolderSizes = calculateFolderSizes
      ? filtered.map((e) =>
          e.isDirectory && folderSizes[e.path] !== undefined
            ? { ...e, size: folderSizes[e.path] }
            : e
        )
      : filtered;
    return sortEntries(withFolderSizes, pane.sortField, pane.sortDirection, foldersFirst);
  }, [
    showingDeepResults,
    deepSearchResults,
    listing,
    pane.filter,
    pane.sortField,
    pane.sortDirection,
    foldersFirst,
    calculateFolderSizes,
    folderSizes,
  ]);

  // Miller Column view loader
  useEffect(() => {
    if (pane.viewMode !== 'columns') return;
    let cancelled = false;
    const segments = getPathSegments(pane.path);
    const tailSegments = segments.slice(-4);
    Promise.all(
      tailSegments.map(async (seg) => {
        try {
          const res = await window.filesAPI.listDirectory(seg.path, showHidden);
          return {
            path: seg.path,
            entries: sortEntries(res.entries, pane.sortField, pane.sortDirection, true),
          };
        } catch {
          return { path: seg.path, entries: [] };
        }
      })
    ).then((cols) => {
      if (!cancelled) setMillerColumns(cols);
    });
    return () => {
      cancelled = true;
    };
  }, [pane.viewMode, pane.path, showHidden, pane.sortField, pane.sortDirection]);

  const segments = useMemo(() => getPathSegments(pane.path), [pane.path]);

  const handleRowClick = (e: React.MouseEvent, entry: FileEntry, idx: number) => {
    e.stopPropagation();
    onFocus();
    if (e.metaKey || e.ctrlKey) {
      const exists = pane.selectedPaths.includes(entry.path);
      onSelect(
        exists
          ? pane.selectedPaths.filter((p) => p !== entry.path)
          : [...pane.selectedPaths, entry.path]
      );
    } else if (e.shiftKey && pane.selectedPaths.length > 0) {
      const lastPath = pane.selectedPaths[pane.selectedPaths.length - 1];
      const lastIdx = sortedEntries.findIndex((item) => item.path === lastPath);
      if (lastIdx !== -1) {
        const start = Math.min(lastIdx, idx);
        const end = Math.max(lastIdx, idx);
        onSelect(sortedEntries.slice(start, end + 1).map((item) => item.path));
        return;
      }
      onSelect([entry.path]);
    } else {
      onSelect([entry.path]);
    }
  };

  const handleDragStart = (e: React.DragEvent, entry: FileEntry) => {
    const draggedPaths = pane.selectedPaths.includes(entry.path)
      ? pane.selectedPaths
      : [entry.path];
    e.dataTransfer.setData('application/x-files-paths', JSON.stringify(draggedPaths));
    e.dataTransfer.effectAllowed = 'copyMove';
  };

  const handleDropOnTarget = (e: React.DragEvent, destDir: string) => {
    e.preventDefault();
    e.stopPropagation();
    setDropTargetPath(null);
    const raw = e.dataTransfer.getData('application/x-files-paths');
    if (!raw) return;
    try {
      const paths = JSON.parse(raw) as string[];
      if (paths.length > 0 && !paths.includes(destDir)) {
        onDropFiles(paths, destDir, e.altKey);
      }
    } catch {
      // ignore
    }
  };

  const renderSortIcon = (field: SortField) => {
    if (pane.sortField !== field) return null;
    return pane.sortDirection === 'asc' ? <ChevronUp size={12} /> : <ChevronDown size={12} />;
  };

  return (
    <section
      className="file-pane"
      onMouseDown={onFocus}
      onDragOver={(e) => {
        if (e.dataTransfer.types.includes('application/x-files-paths')) {
          e.preventDefault();
        }
      }}
      onDrop={(e) => handleDropOnTarget(e, pane.path)}
    >
      {isSplit && (
        <div className={`split-pane-header ${isActive ? 'active' : ''}`}>
          <span style={{ display: 'inline-flex', alignItems: 'center' }}>
            {isActive && <span className="split-active-dot" />}
            {getFolderTitle(pane.path)}
          </span>
          <span style={{ fontSize: 11, color: 'var(--text-tertiary)', fontWeight: 400 }}>
            {listing ? `${listing.totalCount} items` : ''}
          </span>
        </div>
      )}

      {showingDeepResults && (
        <div className="split-pane-header active">
          <span>
            {deepSearchLoading
              ? `Deep searching "${pane.filter.trim()}" in ${getFolderTitle(pane.path)}…`
              : `Deep search: ${sortedEntries.length} match${sortedEntries.length === 1 ? '' : 'es'} in ${getFolderTitle(pane.path)}`}
          </span>
          <button
            className="mac-btn"
            style={{ height: 20, padding: '0 8px', fontSize: 11 }}
            onClick={onExitDeepSearch}
          >
            Done
          </button>
        </div>
      )}

      {/* Main Content Area */}
      <div
        ref={listContainerRef}
        className="file-list-container"
        onClick={() => onSelect([])}
        onContextMenu={(e) => onContextMenu(e, null)}
      >
        {error ? (
          <div className="empty-state">
            <strong style={{ color: 'var(--text-primary)' }}>Unable to open folder</strong>
            <span style={{ fontSize: 12 }}>{error}</span>
            <button className="mac-btn" onClick={onRefresh} style={{ marginTop: 6 }}>
              Retry
            </button>
          </div>
        ) : loading && !listing ? (
          <div className="empty-state">
            <span>Loading…</span>
          </div>
        ) : sortedEntries.length === 0 && pane.viewMode !== 'columns' ? (
          <div className="empty-state">
            <span style={{ fontSize: 13 }}>
              {deepSearchLoading
                ? `Searching subfolders for "${pane.filter}"…`
                : pane.filter
                ? `No items matching "${pane.filter}"`
                : 'Folder is empty'}
            </span>
            {pane.filter && !showingDeepResults && (
              <button className="mac-btn" style={{ marginTop: 8 }} onClick={onEnableDeepSearch}>
                Deep Search Subfolders
              </button>
            )}
          </div>
        ) : pane.viewMode === 'list' ? (
          <>
            <div className="list-header">
              <button className="list-col-btn" onClick={() => onChangeSort('name')}>
                Name {renderSortIcon('name')}
              </button>
              <button className="list-col-btn" onClick={() => onChangeSort('modifiedAt')}>
                Date Modified {renderSortIcon('modifiedAt')}
              </button>
              <button className="list-col-btn right" onClick={() => onChangeSort('size')}>
                Size {renderSortIcon('size')}
              </button>
              <button className="list-col-btn" onClick={() => onChangeSort('kindLabel')}>
                Kind {renderSortIcon('kindLabel')}
              </button>
            </div>
            <div
              key={pane.path}
              className={`list-rows pane-enter ${alternatingRows ? 'striped' : ''}`}
            >
              {sortedEntries.map((entry, idx) => {
                const selected = pane.selectedPaths.includes(entry.path);
                const isRenaming = renamingPath === entry.path;
                const isDropTarget = dropTargetPath === entry.path;
                return (
                  <div
                    key={entry.path}
                    data-entry-path={entry.path}
                    className={`file-row ${selected ? 'selected' : ''} ${
                      selected && isActive ? 'focused' : ''
                    } ${entry.isHidden ? 'hidden-file' : ''} ${isDropTarget ? 'drop-target' : ''}`}
                    draggable
                    onDragStart={(e) => handleDragStart(e, entry)}
                    onDragOver={(e) => {
                      if (
                        entry.isDirectory &&
                        e.dataTransfer.types.includes('application/x-files-paths')
                      ) {
                        e.preventDefault();
                        e.stopPropagation();
                        setDropTargetPath(entry.path);
                      }
                    }}
                    onDragLeave={() => {
                      if (dropTargetPath === entry.path) setDropTargetPath(null);
                    }}
                    onDrop={(e) => {
                      if (entry.isDirectory) handleDropOnTarget(e, entry.path);
                    }}
                    onClick={(e) => handleRowClick(e, entry, idx)}
                    onDoubleClick={(e) => {
                      e.stopPropagation();
                      onOpenEntry(entry);
                    }}
                    onContextMenu={(e) => {
                      e.stopPropagation();
                      if (!selected) onSelect([entry.path]);
                      onContextMenu(e, entry);
                    }}
                  >
                    <div className="file-name-cell">
                      <FileIcon
                        category={entry.category}
                        filePath={entry.path}
                        extension={entry.extension}
                        isDirectory={entry.isDirectory}
                        isSymlink={entry.isSymlink}
                        size={listIconPx}
                      />
                      {isRenaming ? (
                        <input
                          ref={renameInputRef}
                          className="inline-rename-input"
                          value={renameDraft}
                          onChange={(e) => setRenameDraft(e.target.value)}
                          onClick={(e) => e.stopPropagation()}
                          onBlur={() => {
                            if (renameDraft.trim() && renameDraft !== entry.name) {
                              onCommitRename(entry.path, renameDraft.trim());
                            } else {
                              onStartRename(null);
                            }
                          }}
                          onKeyDown={(e) => {
                            e.stopPropagation();
                            if (e.key === 'Enter') {
                              e.preventDefault();
                              if (renameDraft.trim() && renameDraft !== entry.name) {
                                onCommitRename(entry.path, renameDraft.trim());
                              } else {
                                onStartRename(null);
                              }
                            } else if (e.key === 'Escape') {
                              e.preventDefault();
                              onStartRename(null);
                            }
                          }}
                        />
                      ) : (
                        <div style={{ display: 'flex', alignItems: 'baseline', gap: 8, minWidth: 0, flex: 1 }}>
                          <span className="file-name-text">{entry.name}</span>
                          {showingDeepResults && entry.path.startsWith(pane.path + '/') && (
                            <span
                              style={{
                                fontSize: 11,
                                color: selected && isActive ? 'rgba(255,255,255,0.75)' : 'var(--text-tertiary)',
                                overflow: 'hidden',
                                textOverflow: 'ellipsis',
                                whiteSpace: 'nowrap',
                              }}
                            >
                              {entry.path
                                .slice(pane.path.length + 1, entry.path.length - entry.name.length)
                                .replace(/\/$/, '')}
                            </span>
                          )}
                        </div>
                      )}
                    </div>
                    <span className="file-meta-cell">{formatDate(entry.modifiedAt)}</span>
                    <span className="file-meta-cell right">
                      {entry.isDirectory
                        ? calculateFolderSizes
                          ? folderSizes[entry.path] !== undefined
                            ? formatBytes(folderSizes[entry.path])
                            : '…'
                          : '--'
                        : formatBytes(entry.size)}
                    </span>
                    <span className="file-meta-cell">{entry.kindLabel}</span>
                  </div>
                );
              })}
            </div>
          </>
        ) : pane.viewMode === 'grid' ? (
          <div key={pane.path} className="file-grid pane-enter">
            {sortedEntries.map((entry, idx) => {
              const selected = pane.selectedPaths.includes(entry.path);
              const isImage = entry.category === 'image' && entry.extension !== 'heic';
              const thumbUrl = isImage
                ? `files-media://local?path=${encodeURIComponent(entry.path)}`
                : null;
              return (
                <div
                  key={entry.path}
                  data-entry-path={entry.path}
                  className={`grid-card ${selected ? 'selected' : ''} ${
                    selected && isActive ? 'focused' : ''
                  } ${entry.isHidden ? 'hidden-file' : ''}`}
                  draggable
                  onDragStart={(e) => handleDragStart(e, entry)}
                  onClick={(e) => handleRowClick(e, entry, idx)}
                  onDoubleClick={(e) => {
                    e.stopPropagation();
                    onOpenEntry(entry);
                  }}
                  onContextMenu={(e) => {
                    e.stopPropagation();
                    if (!selected) onSelect([entry.path]);
                    onContextMenu(e, entry);
                  }}
                >
                  <div className="grid-thumb">
                    {thumbUrl ? (
                      <img className="grid-photo" src={thumbUrl} alt={entry.name} loading="lazy" />
                    ) : (
                      <FileIcon
                        category={entry.category}
                        filePath={entry.path}
                        extension={entry.extension}
                        isDirectory={entry.isDirectory}
                        isSymlink={entry.isSymlink}
                        size={gridIconPx}
                      />
                    )}
                  </div>
                  <span className="grid-name">{entry.name}</span>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="miller-columns">
            {millerColumns.map((col, colIdx) => {
              const nextColPath = millerColumns[colIdx + 1]?.path;
              return (
                <div key={col.path} className="miller-col">
                  {col.entries.map((entry) => {
                    const isSelected = pane.selectedPaths.includes(entry.path);
                    const isAncestor = nextColPath === entry.path;
                    return (
                      <div
                        key={entry.path}
                        className={`miller-item ${
                          isSelected ? 'selected' : isAncestor ? 'ancestor' : ''
                        }`}
                        onClick={(e) => {
                          e.stopPropagation();
                          onFocus();
                          if (entry.isDirectory) {
                            onNavigate(entry.path);
                          } else {
                            onSelect([entry.path]);
                          }
                        }}
                        onDoubleClick={(e) => {
                          e.stopPropagation();
                          onOpenEntry(entry);
                        }}
                      >
                        <FileIcon
                          category={entry.category}
                          filePath={entry.path}
                          extension={entry.extension}
                          isDirectory={entry.isDirectory}
                          isSymlink={entry.isSymlink}
                          size={16}
                        />
                        <span className="file-name-text" style={{ flex: 1 }}>
                          {entry.name}
                        </span>
                        {entry.isDirectory && <ChevronRight size={12} style={{ opacity: 0.45 }} />}
                      </div>
                    );
                  })}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Quiet Native Finder Path Bar */}
      {showPathBar && (
        <div className="pathbar">
          {segments.map((seg, i) => (
            <React.Fragment key={seg.path}>
              {i > 0 && (
                <ChevronRight size={11} style={{ color: 'var(--text-tertiary)', flexShrink: 0 }} />
              )}
              <button
                className={`pathbar-segment ${i === segments.length - 1 ? 'current' : ''}`}
                onClick={() => onNavigate(seg.path)}
              >
                {seg.label}
              </button>
            </React.Fragment>
          ))}
        </div>
      )}
    </section>
  );
};
