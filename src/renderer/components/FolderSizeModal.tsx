import React from 'react';
import { Loader2, X } from 'lucide-react';
import type { FolderSizeReport } from '../../shared/types';
import { formatBytes, getFolderTitle } from '../utils/format';
import { FileIcon } from './FileIcon';

interface FolderSizeModalProps {
  targetPath: string;
  report: FolderSizeReport | null;
  loading: boolean;
  onClose: () => void;
  onNavigate: (path: string) => void;
}

const SEGMENT_COLORS = [
  '#0a84ff',
  '#5e5ce6',
  '#30d158',
  '#ff9f0a',
  '#ff453a',
  '#64d2ff',
  '#bf5af2',
  '#8e8e93',
];

export const FolderSizeModal: React.FC<FolderSizeModalProps> = ({
  targetPath,
  report,
  loading,
  onClose,
  onNavigate,
}) => {
  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card wide" onClick={(e) => e.stopPropagation()}>
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            padding: '13px 16px',
            borderBottom: '1px solid var(--border-separator)',
          }}
        >
          <div>
            <div style={{ fontSize: 14, fontWeight: 600 }}>{getFolderTitle(targetPath)}</div>
            <div
              style={{
                fontSize: 11.5,
                color: 'var(--text-secondary)',
                fontFamily: 'var(--font-mono)',
              }}
            >
              {targetPath}
            </div>
          </div>
          <button className="toolbar-btn" onClick={onClose}>
            <X size={15} />
          </button>
        </div>

        <div
          style={{
            padding: '14px 16px',
            overflowY: 'auto',
            display: 'flex',
            flexDirection: 'column',
            gap: 14,
          }}
        >
          {loading || !report ? (
            <div className="empty-state" style={{ padding: 44 }}>
              <Loader2 size={20} style={{ animation: 'spin 1s linear infinite' }} />
              <span style={{ fontSize: 12.5 }}>Calculating folder sizes…</span>
            </div>
          ) : (
            <>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
                <div>
                  <span style={{ fontSize: 22, fontWeight: 600, fontVariantNumeric: 'tabular-nums' }}>
                    {formatBytes(report.totalSize)}
                  </span>
                  <span style={{ marginLeft: 10, fontSize: 12, color: 'var(--text-secondary)' }}>
                    {report.totalFiles.toLocaleString()} files, {report.totalFolders.toLocaleString()} folders
                  </span>
                </div>
                <span style={{ fontSize: 11, color: 'var(--text-tertiary)' }}>
                  {report.partial ? 'Sampled' : `${report.elapsedMs} ms`}
                </span>
              </div>

              <div className="storage-bar-stack">
                {report.items.slice(0, 8).map((item, idx) => (
                  <div
                    key={item.path}
                    title={`${item.name}: ${formatBytes(item.size)} (${item.percentage.toFixed(1)}%)`}
                    style={{
                      width: `${Math.max(item.percentage, 1)}%`,
                      background: SEGMENT_COLORS[idx % SEGMENT_COLORS.length],
                    }}
                  />
                ))}
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                {report.items.map((item, idx) => {
                  const color = idx < 8 ? SEGMENT_COLORS[idx] : 'var(--text-tertiary)';
                  return (
                    <div
                      key={item.path}
                      className="palette-item"
                      onClick={() => {
                        if (item.isDirectory) {
                          onNavigate(item.path);
                          onClose();
                        }
                      }}
                    >
                      <div className="palette-item-left" style={{ flex: 1 }}>
                        <span
                          style={{
                            width: 7,
                            height: 7,
                            borderRadius: 99,
                            background: color,
                            flexShrink: 0,
                          }}
                        />
                        <FileIcon
                          category={item.isDirectory ? 'folder' : 'other'}
                          filePath={item.path}
                          isDirectory={item.isDirectory}
                          size={16}
                        />
                        <span className="palette-item-title">{item.name}</span>
                      </div>
                      <div
                        style={{
                          fontSize: 12,
                          color: 'var(--text-secondary)',
                          fontVariantNumeric: 'tabular-nums',
                          flexShrink: 0,
                        }}
                      >
                        <span style={{ color: 'var(--text-primary)', fontWeight: 500 }}>
                          {formatBytes(item.size)}
                        </span>{' '}
                        ({item.percentage.toFixed(1)}%)
                      </div>
                    </div>
                  );
                })}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
