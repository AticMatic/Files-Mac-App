import type { FileEntry, SortDirection, SortField } from '../../shared/types';

export function formatBytes(bytes: number, decimals = 1): string {
  if (!bytes || bytes <= 0) return '0 B';
  const k = 1000; // macOS Finder uses base-10 (1 KB = 1000 B)
  const units = ['B', 'KB', 'MB', 'GB', 'TB', 'PB'];
  const i = Math.min(Math.floor(Math.log(bytes) / Math.log(k)), units.length - 1);
  const val = bytes / Math.pow(k, i);
  return `${val >= 100 || i === 0 ? Math.round(val) : val.toFixed(decimals)} ${units[i]}`;
}

export function formatDate(timestamp: number): string {
  if (!timestamp) return '—';
  const date = new Date(timestamp);
  const now = new Date();
  const isToday =
    date.getDate() === now.getDate() &&
    date.getMonth() === now.getMonth() &&
    date.getFullYear() === now.getFullYear();

  const timeStr = date.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  if (isToday) return `Today, ${timeStr}`;

  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  const isYesterday =
    date.getDate() === yesterday.getDate() &&
    date.getMonth() === yesterday.getMonth() &&
    date.getFullYear() === yesterday.getFullYear();
  if (isYesterday) return `Yesterday, ${timeStr}`;

  if (date.getFullYear() === now.getFullYear()) {
    return date.toLocaleDateString([], { month: 'short', day: 'numeric' }) + `, ${timeStr}`;
  }
  return date.toLocaleDateString([], { year: 'numeric', month: 'short', day: 'numeric' });
}

export function getPathSegments(fullPath: string): Array<{ label: string; path: string }> {
  if (!fullPath || fullPath === '/') {
    return [{ label: 'Macintosh HD', path: '/' }];
  }
  const parts = fullPath.split('/').filter(Boolean);
  const segments: Array<{ label: string; path: string }> = [{ label: 'Macintosh HD', path: '/' }];
  let current = '';
  for (const part of parts) {
    current += `/${part}`;
    segments.push({ label: part, path: current });
  }
  return segments;
}

export function getFolderTitle(fullPath: string): string {
  if (!fullPath || fullPath === '/') return 'Macintosh HD';
  const parts = fullPath.split('/').filter(Boolean);
  return parts[parts.length - 1] || 'Macintosh HD';
}

export function sortEntries(
  entries: FileEntry[],
  field: SortField,
  direction: SortDirection,
  foldersFirst = true
): FileEntry[] {
  const dir = direction === 'asc' ? 1 : -1;
  return [...entries].sort((a, b) => {
    if (foldersFirst && a.isDirectory !== b.isDirectory) {
      return a.isDirectory ? -1 : 1;
    }
    switch (field) {
      case 'name':
        return a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: 'base' }) * dir;
      case 'modifiedAt':
        return (a.modifiedAt - b.modifiedAt) * dir;
      case 'size':
        return (a.size - b.size) * dir;
      case 'kindLabel':
        return a.kindLabel.localeCompare(b.kindLabel) * dir;
      default:
        return 0;
    }
  });
}

export function escapeHtml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

export function highlightCodeLine(line: string): string {
  const escaped = escapeHtml(line);
  // Simple, fast single-pass tokenizer for comments, strings, numbers, keywords
  const commentMatch = escaped.match(/^(\s*)(\/\/.*|#.*)$/);
  if (commentMatch) {
    return `${commentMatch[1]}<span class="tok-com">${commentMatch[2]}</span>`;
  }
  return escaped
    .replace(/(&quot;|"|'|`)(?:(?=(\\?))\2.)*?\1/g, '<span class="tok-str">$&</span>')
    .replace(
      /\b(const|let|var|function|return|import|export|from|type|interface|class|extends|async|await|if|else|for|while|switch|case|break|default|try|catch|throw|new|true|false|null|undefined|def|struct|enum|impl|pub|fn|func|package|public|private|static|void)\b/g,
      '<span class="tok-kw">$1</span>'
    )
    .replace(/\b(\d+(?:\.\d+)?)\b/g, '<span class="tok-num">$1</span>');
}
