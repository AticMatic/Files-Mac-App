import React, { useState } from 'react';
import {
  Clock,
  Code2,
  Download,
  FileText,
  Film,
  Folder,
  Gauge,
  HardDrive,
  Home,
  Image as ImageIcon,
  LayoutGrid,
  Monitor,
  Music,
  Pin,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import type { SidebarLocation, VolumeInfo } from '../../shared/types';
import { formatBytes, getFolderTitle } from '../utils/format';

interface SidebarProps {
  favorites: SidebarLocation[];
  pinnedPaths: string[];
  recentPaths: string[];
  volumes: VolumeInfo[];
  activePath: string;
  utilityActive: boolean;
  onNavigate: (path: string) => void;
  onDropFiles: (sourcePaths: string[], destinationDir: string, isCopy: boolean) => void;
  onOpenUtility: () => void;
  onOpenSettings: () => void;
  onUnpin: (path: string) => void;
}

function renderFavoriteIcon(icon: string) {
  const props = { size: 15, strokeWidth: 1.75 };
  switch (icon) {
    case 'home':
      return <Home {...props} />;
    case 'monitor':
      return <Monitor {...props} />;
    case 'file-text':
      return <FileText {...props} />;
    case 'download':
      return <Download {...props} />;
    case 'grid':
      return <LayoutGrid {...props} />;
    case 'image':
      return <ImageIcon {...props} />;
    case 'music':
      return <Music {...props} />;
    case 'film':
      return <Film {...props} />;
    case 'code':
      return <Code2 {...props} />;
    default:
      return <Folder {...props} />;
  }
}

export const Sidebar: React.FC<SidebarProps> = ({
  favorites,
  pinnedPaths,
  recentPaths,
  volumes,
  activePath,
  utilityActive,
  onNavigate,
  onDropFiles,
  onOpenUtility,
  onOpenSettings,
  onUnpin,
}) => {
  const [dropTarget, setDropTarget] = useState<string | null>(null);

  const dropHandlers = (destPath: string) => ({
    onDragOver: (e: React.DragEvent) => {
      if (e.dataTransfer.types.includes('application/x-files-paths')) {
        e.preventDefault();
        e.dataTransfer.dropEffect = e.altKey ? 'copy' : 'move';
        if (dropTarget !== destPath) setDropTarget(destPath);
      }
    },
    onDragLeave: () => {
      if (dropTarget === destPath) setDropTarget(null);
    },
    onDrop: (e: React.DragEvent) => {
      e.preventDefault();
      e.stopPropagation();
      setDropTarget(null);
      const raw = e.dataTransfer.getData('application/x-files-paths');
      if (!raw) return;
      try {
        const paths = JSON.parse(raw) as string[];
        if (paths.length > 0 && !paths.includes(destPath)) {
          onDropFiles(paths, destPath, e.altKey);
        }
      } catch {
        // ignore
      }
    },
  });
  return (
    <aside className="sidebar" aria-label="Sidebar navigation">
      {/* Space for macOS traffic lights */}
      <div className="sidebar-drag-header" />

      <div className="sidebar-scroll">
        <div>
          <div className="sidebar-section-title">Favorites</div>
          <div className="sidebar-list">
            {favorites.map((loc) => (
              <button
                key={loc.id}
                className={`sidebar-item ${!utilityActive && activePath === loc.path ? 'active' : ''} ${
                  dropTarget === loc.path ? 'drop-target' : ''
                }`}
                onClick={() => onNavigate(loc.path)}
                title={`${loc.path} (Drop files here to move, ⌥+Drop to copy)`}
                {...dropHandlers(loc.path)}
              >
                <span className="sidebar-item-icon">{renderFavoriteIcon(loc.icon)}</span>
                <span className="sidebar-item-label">{loc.name}</span>
              </button>
            ))}
          </div>
        </div>

        {pinnedPaths.length > 0 && (
          <div>
            <div className="sidebar-section-title">Pinned</div>
            <div className="sidebar-list">
              {pinnedPaths.map((p) => (
                <div
                  key={p}
                  className={`sidebar-item ${!utilityActive && activePath === p ? 'active' : ''} ${
                    dropTarget === p ? 'drop-target' : ''
                  }`}
                  onClick={() => onNavigate(p)}
                  title={`${p} (Drop files here to move, ⌥+Drop to copy)`}
                  {...dropHandlers(p)}
                >
                  <span className="sidebar-item-icon">
                    <Pin size={14} strokeWidth={1.75} />
                  </span>
                  <span className="sidebar-item-label">{getFolderTitle(p)}</span>
                  <button
                    className="sidebar-unpin"
                    onClick={(e) => {
                      e.stopPropagation();
                      onUnpin(p);
                    }}
                    title="Unpin"
                  >
                    <X size={11} />
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

        {volumes.length > 0 && (
          <div>
            <div className="sidebar-section-title">Locations</div>
            <div className="sidebar-list">
              {volumes.map((vol) => (
                <button
                  key={vol.path}
                  className={`sidebar-item ${!utilityActive && activePath === vol.path ? 'active' : ''}`}
                  onClick={() => onNavigate(vol.path)}
                  title={
                    vol.totalBytes > 0
                      ? `${vol.path} — ${formatBytes(vol.freeBytes)} available of ${formatBytes(vol.totalBytes)}`
                      : vol.path
                  }
                >
                  <span className="sidebar-item-icon">
                    <HardDrive size={14} strokeWidth={1.75} />
                  </span>
                  <span className="sidebar-item-label">{vol.name}</span>
                  {vol.freeBytes > 0 && (
                    <span className="sidebar-item-meta">{formatBytes(vol.freeBytes, 0)}</span>
                  )}
                </button>
              ))}
            </div>
          </div>
        )}

        <div>
          <div className="sidebar-section-title">Utilities</div>
          <div className="sidebar-list">
            <button
              className={`sidebar-item ${utilityActive ? 'active' : ''}`}
              onClick={onOpenUtility}
              title="Clean up storage caches, duplicates, and monitor macOS memory"
            >
              <span className="sidebar-item-icon">
                <Gauge size={14} strokeWidth={1.75} />
              </span>
              <span className="sidebar-item-label">Cleanup & Memory</span>
            </button>
          </div>
        </div>

        {recentPaths.length > 0 && (
          <div>
            <div className="sidebar-section-title">Recents</div>
            <div className="sidebar-list">
              {recentPaths.slice(0, 5).map((p) => (
                <button
                  key={p}
                  className={`sidebar-item ${!utilityActive && activePath === p ? 'active' : ''} ${
                    dropTarget === p ? 'drop-target' : ''
                  }`}
                  onClick={() => onNavigate(p)}
                  title={p}
                  {...dropHandlers(p)}
                >
                  <span className="sidebar-item-icon" style={{ opacity: 0.72 }}>
                    <Clock size={14} strokeWidth={1.75} />
                  </span>
                  <span className="sidebar-item-label">{getFolderTitle(p)}</span>
                </button>
              ))}
            </div>
          </div>
        )}
      </div>

      <div className="sidebar-footer">
        <button
          className="sidebar-item"
          onClick={onOpenSettings}
          title="Settings & Customization (⌘,)"
        >
          <span className="sidebar-item-icon">
            <SlidersHorizontal size={14} strokeWidth={1.75} />
          </span>
          <span className="sidebar-item-label">Settings</span>
          <span className="sidebar-item-meta">⌘,</span>
        </button>
      </div>
    </aside>
  );
};
