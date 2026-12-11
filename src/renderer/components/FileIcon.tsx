import React, { useEffect, useState } from 'react';
import { File, Folder, Link2 } from 'lucide-react';
import type { FileCategory } from '../../shared/types';

interface FileIconProps {
  category: FileCategory;
  filePath?: string;
  extension?: string;
  isDirectory?: boolean;
  isSymlink?: boolean;
  size?: number;
}

const rendererIconCache = new Map<string, string>();

function getClientCacheKey(filePath: string, isDirectory: boolean, extension: string): string {
  const lowerExt = extension.toLowerCase();
  if (lowerExt === 'app') return `app:${filePath}`;
  if (isDirectory) {
    return filePath.split('/').length <= 4 ? `dir:${filePath}` : 'generic:folder';
  }
  return `ext:${lowerExt || 'none'}`;
}

export const FileIcon: React.FC<FileIconProps> = ({
  category,
  filePath,
  extension = '',
  isDirectory = category === 'folder' || category === 'app',
  isSymlink,
  size = 18,
}) => {
  const cacheKey = filePath ? getClientCacheKey(filePath, isDirectory, extension) : null;
  const [nativeUrl, setNativeUrl] = useState<string | null>(() =>
    cacheKey ? rendererIconCache.get(cacheKey) || null : null
  );

  useEffect(() => {
    if (!filePath || !cacheKey) return;
    const existing = rendererIconCache.get(cacheKey);
    if (existing) {
      setNativeUrl(existing);
      return;
    }
    let cancelled = false;
    window.filesAPI
      .getFileIcon(filePath, isDirectory, extension)
      .then((url) => {
        if (url) {
          rendererIconCache.set(cacheKey, url);
          if (!cancelled) setNativeUrl(url);
        }
      })
      .catch(() => {
        // Fallback silently
      });
    return () => {
      cancelled = true;
    };
  }, [filePath, cacheKey, isDirectory, extension]);

  const iconEl = nativeUrl ? (
    <img
      src={nativeUrl}
      alt=""
      width={size}
      height={size}
      draggable={false}
      style={{
        width: size,
        height: size,
        objectFit: 'contain',
        flexShrink: 0,
        display: 'block',
      }}
    />
  ) : isDirectory ? (
    <Folder
      size={size}
      strokeWidth={1.6}
      style={{ flexShrink: 0, color: 'var(--folder-color)' }}
      fill="currentColor"
      fillOpacity={0.85}
    />
  ) : (
    <File
      size={size}
      strokeWidth={1.6}
      style={{ flexShrink: 0, color: 'var(--text-secondary)' }}
    />
  );

  if (!isSymlink) return iconEl;

  return (
    <span style={{ position: 'relative', display: 'inline-flex', alignItems: 'center', flexShrink: 0 }}>
      {iconEl}
      <Link2
        size={Math.max(9, Math.round(size * 0.48))}
        style={{
          position: 'absolute',
          right: -2,
          bottom: -1,
          color: 'var(--text-primary)',
          background: 'var(--bg-canvas)',
          borderRadius: 2,
          padding: 1,
        }}
      />
    </span>
  );
};
