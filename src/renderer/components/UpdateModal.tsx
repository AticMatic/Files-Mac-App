import React from 'react';
import { CheckCircle2, Download, ExternalLink, Loader2, RefreshCw, X } from 'lucide-react';
import type { UpdateDownloadProgress, UpdateInfo } from '../../shared/types';
import { formatBytes } from '../utils/format';

interface UpdateModalProps {
  updateInfo: UpdateInfo | null;
  checking: boolean;
  error: string | null;
  downloading: boolean;
  progress: UpdateDownloadProgress | null;
  onCheckAgain: () => void;
  onDownload: () => void;
  onClose: () => void;
}

export const UpdateModal: React.FC<UpdateModalProps> = ({
  updateInfo,
  checking,
  error,
  downloading,
  progress,
  onCheckAgain,
  onDownload,
  onClose,
}) => {
  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card" style={{ width: 500 }} onClick={(e) => e.stopPropagation()}>
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            padding: '13px 16px',
            borderBottom: '1px solid var(--border-separator)',
          }}
        >
          <strong style={{ fontSize: 14 }}>Software Update</strong>
          <button className="toolbar-btn" onClick={onClose} aria-label="Close">
            <X size={15} />
          </button>
        </div>

        <div style={{ padding: '18px 18px 14px', display: 'flex', flexDirection: 'column', gap: 14 }}>
          {checking ? (
            <div className="empty-state" style={{ padding: 28 }}>
              <Loader2 size={20} style={{ animation: 'spin 1s linear infinite' }} />
              <span style={{ fontSize: 13 }}>Checking GitHub Releases for updates…</span>
            </div>
          ) : error ? (
            <div className="empty-state" style={{ padding: 22 }}>
              <strong style={{ color: 'var(--text-primary)' }}>Unable to check for updates</strong>
              <span style={{ fontSize: 12 }}>{error}</span>
              <button className="mac-btn" style={{ marginTop: 8 }} onClick={onCheckAgain}>
                <RefreshCw size={12} /> Try Again
              </button>
            </div>
          ) : updateInfo?.hasUpdate ? (
            <>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                <div>
                  <div style={{ fontSize: 15, fontWeight: 600 }}>
                    {updateInfo.releaseName} is available
                  </div>
                  <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 2 }}>
                    You have v{updateInfo.currentVersion} — latest is v{updateInfo.latestVersion}
                    {updateInfo.assetSize > 0 ? ` (${formatBytes(updateInfo.assetSize)})` : ''}
                  </div>
                </div>
              </div>

              {updateInfo.releaseNotes && (
                <div
                  style={{
                    maxHeight: 200,
                    overflowY: 'auto',
                    padding: '10px 12px',
                    borderRadius: 'var(--radius-sm)',
                    background: 'var(--bg-header)',
                    border: '1px solid var(--border-separator)',
                    fontSize: 12,
                    lineHeight: 1.5,
                    whiteSpace: 'pre-wrap',
                    color: 'var(--text-secondary)',
                    userSelect: 'text',
                  }}
                >
                  {updateInfo.releaseNotes}
                </div>
              )}

              {downloading && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11.5 }}>
                    <span>Downloading {updateInfo.assetName}…</span>
                    <span style={{ fontVariantNumeric: 'tabular-nums' }}>
                      {progress ? `${progress.percent}%` : 'Starting…'}
                    </span>
                  </div>
                  <div className="storage-bar-stack" style={{ height: 6 }}>
                    <div
                      style={{
                        width: `${progress?.percent || 4}%`,
                        background: 'var(--accent)',
                        transition: 'width 150ms ease',
                      }}
                    />
                  </div>
                </div>
              )}
            </>
          ) : updateInfo ? (
            <div className="empty-state" style={{ padding: 24 }}>
              <CheckCircle2 size={28} style={{ color: '#30d158' }} strokeWidth={1.75} />
              <strong style={{ color: 'var(--text-primary)', fontSize: 14 }}>
                Files is up to date
              </strong>
              <span style={{ fontSize: 12 }}>
                Files v{updateInfo.currentVersion} is currently the newest version available.
              </span>
            </div>
          ) : null}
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
          <div>
            {updateInfo?.releaseUrl && (
              <button
                className="mac-btn"
                onClick={() => window.filesAPI.openExternalUrl(updateInfo.releaseUrl)}
              >
                <ExternalLink size={12} /> Release Notes
              </button>
            )}
          </div>
          <div style={{ display: 'flex', gap: 8 }}>
            <button className="mac-btn" onClick={onClose}>
              Close
            </button>
            {updateInfo?.hasUpdate && updateInfo.downloadUrl && updateInfo.assetName && (
              <button className="mac-btn primary" disabled={downloading} onClick={onDownload}>
                <Download size={12.5} />
                {downloading ? 'Downloading…' : 'Download & Open Installer'}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
