import React, { useEffect, useState } from 'react';
import {
  Copy,
  ExternalLink,
  Eye,
  FolderInput,
  FolderOpen,
  PieChart,
  Terminal,
  Wand2,
} from 'lucide-react';
import type { FileEntry, FilePreviewData, OpenWithApp } from '../../shared/types';
import { formatBytes, formatDate, highlightCodeLine } from '../utils/format';
import { FileIcon } from './FileIcon';

interface InspectorPanelProps {
  selectedEntries: FileEntry[];
  currentDir: string;
  showIcons: boolean;
  onQuickLook: (path: string) => void;
  onOpen: (entry: FileEntry) => void;
  onReveal: (path: string) => void;
  onCopyPath: (path: string) => void;
  onAnalyzeFolder: (path: string) => void;
  onBatchRename: () => void;
  onOpenTransfer: (mode: 'move' | 'copy') => void;
  onOpenTerminal: (dirPath: string) => void;
}

export const InspectorPanel: React.FC<InspectorPanelProps> = ({
  selectedEntries,
  currentDir,
  showIcons,
  onQuickLook,
  onOpen,
  onReveal,
  onCopyPath,
  onAnalyzeFolder,
  onBatchRename,
  onOpenTransfer,
  onOpenTerminal,
}) => {
  const [preview, setPreview] = useState<FilePreviewData | null>(null);
  const [openWithApps, setOpenWithApps] = useState<OpenWithApp[]>([]);
  const [loading, setLoading] = useState(false);

  const primary = selectedEntries.length === 1 ? selectedEntries[0] : null;

  useEffect(() => {
    if (!primary) {
      setPreview(null);
      setOpenWithApps([]);
      return;
    }
    let cancelled = false;
    setLoading(true);
    window.filesAPI
      .getFilePreview(primary.path)
      .then((data) => {
        if (!cancelled) setPreview(data);
      })
      .catch(() => {
        if (!cancelled) setPreview(null);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    window.filesAPI
      .getOpenWithApps(primary.path, primary.category, primary.isDirectory)
      .then((apps) => {
        if (!cancelled) setOpenWithApps(apps);
      })
      .catch(() => {
        if (!cancelled) setOpenWithApps([]);
      });

    return () => {
      cancelled = true;
    };
  }, [primary?.path, primary?.modifiedAt, primary?.category, primary?.isDirectory]);

  if (selectedEntries.length === 0) {
    return (
      <aside className="inspector" aria-label="Preview">
        <div className="empty-state" style={{ padding: 24 }}>
          <span style={{ fontSize: 12.5 }}>Select an item to preview</span>
          <button
            className="mac-btn"
            style={{ marginTop: 10 }}
            onClick={() => onAnalyzeFolder(currentDir)}
          >
            Analyze Folder Size…
          </button>
        </div>
      </aside>
    );
  }

  if (selectedEntries.length > 1) {
    const totalBytes = selectedEntries.reduce((acc, e) => acc + (e.isDirectory ? 0 : e.size), 0);
    const folderCount = selectedEntries.filter((e) => e.isDirectory).length;
    const fileCount = selectedEntries.length - folderCount;
    return (
      <aside className="inspector" aria-label="Multiple selection">
        <div className="inspector-header">
          <div className="inspector-title">{selectedEntries.length} items selected</div>
          <div className="inspector-subtitle">
            {fileCount > 0 ? `${fileCount} file${fileCount > 1 ? 's' : ''}` : ''}
            {fileCount > 0 && folderCount > 0 ? ', ' : ''}
            {folderCount > 0 ? `${folderCount} folder${folderCount > 1 ? 's' : ''}` : ''}
          </div>
        </div>
        <div className="inspector-meta-grid">
          <div className="meta-row">
            <span className="meta-key">Total Size</span>
            <span className="meta-val">{formatBytes(totalBytes)}</span>
          </div>
        </div>
        <div className="inspector-actions">
          <button className="mac-btn primary" onClick={() => onOpenTransfer('move')}>
            {showIcons && <FolderInput size={13} strokeWidth={1.75} />}
            Move To…
          </button>
          <button className="mac-btn" onClick={() => onOpenTransfer('copy')}>
            {showIcons && <Copy size={13} strokeWidth={1.75} />}
            Copy To…
          </button>
          <button className="mac-btn" onClick={onBatchRename}>
            {showIcons && <Wand2 size={13} strokeWidth={1.75} />}
            Batch Rename…
          </button>
          <button
            className="mac-btn"
            onClick={() => onCopyPath(selectedEntries.map((e) => e.path).join('\n'))}
          >
            {showIcons && <Copy size={13} strokeWidth={1.75} />}
            Copy Paths
          </button>
        </div>
      </aside>
    );
  }

  const entry = primary!;
  const codeLines = preview?.textContent ? preview.textContent.split('\n').slice(0, 120) : [];

  return (
    <aside className="inspector" aria-label="Preview">
      {/* Native Finder Order: Preview at top, then Title, then Information */}
      <div className="inspector-preview">
        {loading ? (
          <div style={{ fontSize: 12, color: 'var(--text-tertiary)', padding: '24px 0' }}>
            Loading…
          </div>
        ) : preview?.kind === 'image' && preview.mediaUrl ? (
          <div className="preview-media-box">
            <img src={preview.mediaUrl} alt={entry.name} />
          </div>
        ) : preview?.kind === 'video' && preview.mediaUrl ? (
          <div className="preview-media-box">
            <video src={preview.mediaUrl} controls preload="metadata" />
          </div>
        ) : preview?.kind === 'audio' && preview.mediaUrl ? (
          <audio src={preview.mediaUrl} controls style={{ width: '100%' }} />
        ) : preview?.kind === 'pdf' && preview.mediaUrl ? (
          <div className="preview-media-box" style={{ height: 220 }}>
            <iframe
              src={preview.mediaUrl}
              title={entry.name}
              style={{ width: '100%', height: '100%', border: 'none' }}
            />
          </div>
        ) : (preview?.kind === 'code' || preview?.kind === 'markdown') &&
          preview.textContent !== undefined ? (
          <div style={{ width: '100%' }}>
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                marginBottom: 6,
                fontSize: 11,
                color: 'var(--text-secondary)',
              }}
            >
              <span>
                {preview.language || 'Text'} · {preview.lineCount} lines
              </span>
              <button
                className="mac-btn"
                style={{ height: 20, padding: '0 7px', fontSize: 10.5 }}
                onClick={() => window.filesAPI.copyToClipboard(preview.textContent || '')}
                title="Copy file content"
              >
                {showIcons && <Copy size={10.5} />} Copy
              </button>
            </div>
            <div className="preview-code-box">
              {codeLines.map((line, i) => (
                <div key={i} style={{ display: 'flex', gap: 10 }}>
                  <span
                    style={{
                      color: 'var(--text-tertiary)',
                      minWidth: 22,
                      textAlign: 'right',
                      userSelect: 'none',
                    }}
                  >
                    {i + 1}
                  </span>
                  <span dangerouslySetInnerHTML={{ __html: highlightCodeLine(line) || ' ' }} />
                </div>
              ))}
            </div>
          </div>
        ) : (
          <div style={{ padding: '14px 0' }}>
            <FileIcon
              category={entry.category}
              filePath={entry.path}
              extension={entry.extension}
              isDirectory={entry.isDirectory}
              isSymlink={entry.isSymlink}
              size={84}
            />
          </div>
        )}
      </div>

      <div className="inspector-header">
        <div className="inspector-title">{entry.name}</div>
        <div className="inspector-subtitle">
          {entry.kindLabel}
          {!entry.isDirectory ? ` — ${formatBytes(entry.size)}` : ''}
        </div>
      </div>

      <div className="inspector-meta-grid">
        <div className="meta-row">
          <span className="meta-key">Created</span>
          <span className="meta-val">{formatDate(entry.createdAt)}</span>
        </div>
        <div className="meta-row">
          <span className="meta-key">Modified</span>
          <span className="meta-val">{formatDate(entry.modifiedAt)}</span>
        </div>
        {preview &&
          Object.entries(preview.metadata).map(([k, v]) => (
            <div className="meta-row" key={k}>
              <span className="meta-key">{k}</span>
              <span className="meta-val" title={v}>
                {v}
              </span>
            </div>
          ))}
      </div>

      <div className="inspector-actions">
        <button className="mac-btn" onClick={() => onOpen(entry)}>
          {showIcons && <ExternalLink size={13} strokeWidth={1.75} />}
          Open
        </button>
        <button className="mac-btn" onClick={() => onQuickLook(entry.path)}>
          {showIcons && <Eye size={13} strokeWidth={1.75} />}
          Quick Look
        </button>
        <button className="mac-btn" onClick={() => onOpenTransfer('move')}>
          {showIcons && <FolderInput size={13} strokeWidth={1.75} />}
          Move To…
        </button>
        <button className="mac-btn" onClick={() => onOpenTransfer('copy')}>
          {showIcons && <Copy size={13} strokeWidth={1.75} />}
          Copy To…
        </button>
        {entry.isDirectory ? (
          <>
            <button className="mac-btn" onClick={() => onAnalyzeFolder(entry.path)}>
              {showIcons && <PieChart size={13} strokeWidth={1.75} />}
              Folder Size
            </button>
            <button className="mac-btn" onClick={() => onOpenTerminal(entry.path)}>
              {showIcons && <Terminal size={13} strokeWidth={1.75} />}
              Terminal
            </button>
          </>
        ) : (
          <>
            <button className="mac-btn" onClick={() => onCopyPath(entry.path)}>
              {showIcons && <Copy size={13} strokeWidth={1.75} />}
              Copy Path
            </button>
            <button className="mac-btn" onClick={() => onReveal(entry.path)}>
              {showIcons && <FolderOpen size={13} strokeWidth={1.75} />}
              Finder
            </button>
          </>
        )}
      </div>

      {openWithApps.length > 0 && (
        <div
          style={{
            padding: '10px 16px 14px',
            borderTop: '1px solid var(--border-separator)',
            display: 'flex',
            flexDirection: 'column',
            gap: 6,
          }}
        >
          <div style={{ fontSize: 11, fontWeight: 600, color: 'var(--text-tertiary)' }}>
            Open With
          </div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5 }}>
            {openWithApps.slice(0, 6).map((app) => (
              <button
                key={app.appPath}
                className="mac-btn"
                style={{ height: 24, padding: '0 8px', fontSize: 11.5 }}
                onClick={() => window.filesAPI.openWithApp(entry.path, app.appPath)}
                title={`Open in ${app.name}`}
              >
                {app.name}
              </button>
            ))}
          </div>
        </div>
      )}
    </aside>
  );
};
