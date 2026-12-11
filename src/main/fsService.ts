import fs from 'node:fs/promises';
import { constants as fsConstants, existsSync } from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { app, shell } from 'electron';
import type {
  AppEnvironment,
  BatchRenameOperation,
  BatchRenameResult,
  DirectoryListing,
  FileCategory,
  FileEntry,
  FilePreviewData,
  FolderSizeItem,
  FolderSizeReport,
  GitRepoStatus,
  SidebarLocation,
  VolumeInfo,
} from '../shared/types';

const execFileAsync = promisify(execFile);

const IMAGE_EXTS = new Set([
  'png', 'jpg', 'jpeg', 'gif', 'webp', 'svg', 'bmp', 'ico', 'avif', 'heic', 'heif', 'tiff', 'tif',
]);
const VIDEO_EXTS = new Set(['mp4', 'mov', 'webm', 'mkv', 'm4v', 'avi', 'ogv']);
const AUDIO_EXTS = new Set(['mp3', 'wav', 'm4a', 'aac', 'flac', 'ogg', 'aiff', 'opus']);
const MARKDOWN_EXTS = new Set(['md', 'mdx', 'markdown']);
const PDF_EXTS = new Set(['pdf']);
const ARCHIVE_EXTS = new Set(['zip', 'tar', 'gz', 'tgz', 'bz2', 'xz', '7z', 'rar', 'dmg', 'pkg', 'iso']);
const DOCUMENT_EXTS = new Set(['doc', 'docx', 'xls', 'xlsx', 'ppt', 'pptx', 'pages', 'numbers', 'key', 'rtf', 'txt', 'csv']);

const CODE_LANG_MAP: Record<string, string> = {
  ts: 'TypeScript',
  tsx: 'TSX',
  js: 'JavaScript',
  jsx: 'JSX',
  mjs: 'JavaScript',
  cjs: 'JavaScript',
  json: 'JSON',
  jsonc: 'JSON',
  html: 'HTML',
  htm: 'HTML',
  css: 'CSS',
  scss: 'SCSS',
  less: 'Less',
  py: 'Python',
  rs: 'Rust',
  swift: 'Swift',
  go: 'Go',
  rb: 'Ruby',
  java: 'Java',
  kt: 'Kotlin',
  c: 'C',
  h: 'C Header',
  cpp: 'C++',
  cc: 'C++',
  hpp: 'C++ Header',
  cs: 'C#',
  php: 'PHP',
  sh: 'Shell',
  zsh: 'Zsh',
  bash: 'Bash',
  fish: 'Fish',
  yml: 'YAML',
  yaml: 'YAML',
  toml: 'TOML',
  xml: 'XML',
  sql: 'SQL',
  graphql: 'GraphQL',
  gql: 'GraphQL',
  dockerfile: 'Dockerfile',
  env: 'Env',
  ini: 'INI',
  conf: 'Config',
  vue: 'Vue',
  svelte: 'Svelte',
  dart: 'Dart',
  lua: 'Lua',
  r: 'R',
  zig: 'Zig',
  ex: 'Elixir',
  exs: 'Elixir',
  plist: 'Property List',
  lock: 'Lockfile',
  log: 'Log',
};

const TEXT_FILENAMES = new Set([
  'dockerfile', 'makefile', 'gemfile', 'procfile', 'license', 'readme', 'changelog',
  '.gitignore', '.gitattributes', '.npmrc', '.nvmrc', '.eslintrc', '.prettierrc',
  '.zshrc', '.bashrc', '.bash_profile', '.zprofile', '.editorconfig', '.env', '.env.local',
]);

function formatPermissions(mode: number): string {
  const chars = ['r', 'w', 'x'];
  let out = '';
  for (let i = 2; i >= 0; i--) {
    const bits = (mode >> (i * 3)) & 7;
    for (let j = 0; j < 3; j++) {
      out += bits & (4 >> j) ? chars[j] : '-';
    }
  }
  return out;
}

function classifyEntry(name: string, ext: string, isDirectory: boolean): { category: FileCategory; kindLabel: string } {
  const lowerExt = ext.toLowerCase();
  if (isDirectory) {
    if (lowerExt === 'app') return { category: 'app', kindLabel: 'Application' };
    return { category: 'folder', kindLabel: 'Folder' };
  }
  if (IMAGE_EXTS.has(lowerExt)) return { category: 'image', kindLabel: `${lowerExt.toUpperCase()} Image` };
  if (VIDEO_EXTS.has(lowerExt)) return { category: 'video', kindLabel: `${lowerExt.toUpperCase()} Video` };
  if (AUDIO_EXTS.has(lowerExt)) return { category: 'audio', kindLabel: `${lowerExt.toUpperCase()} Audio` };
  if (MARKDOWN_EXTS.has(lowerExt)) return { category: 'markdown', kindLabel: 'Markdown' };
  if (PDF_EXTS.has(lowerExt)) return { category: 'pdf', kindLabel: 'PDF Document' };
  if (ARCHIVE_EXTS.has(lowerExt)) return { category: 'archive', kindLabel: `${lowerExt.toUpperCase()} Archive` };
  if (CODE_LANG_MAP[lowerExt]) return { category: 'code', kindLabel: CODE_LANG_MAP[lowerExt] };
  if (TEXT_FILENAMES.has(name.toLowerCase())) return { category: 'code', kindLabel: 'Plain Text' };
  if (DOCUMENT_EXTS.has(lowerExt)) return { category: 'document', kindLabel: `${lowerExt.toUpperCase()} Document` };
  return { category: 'other', kindLabel: lowerExt ? `${lowerExt.toUpperCase()} File` : 'Document' };
}

async function buildFileEntry(fullPath: string, name?: string): Promise<FileEntry | null> {
  try {
    const lstat = await fs.lstat(fullPath);
    const isSymlink = lstat.isSymbolicLink();
    let stat = lstat;
    if (isSymlink) {
      try {
        stat = await fs.stat(fullPath);
      } catch {
        // Broken symlink; keep lstat
      }
    }
    const baseName = name ?? path.basename(fullPath);
    const isDirectory = stat.isDirectory();
    const rawExt = path.extname(baseName);
    const extension = rawExt.startsWith('.') ? rawExt.slice(1).toLowerCase() : '';
    const { category, kindLabel } = classifyEntry(baseName, extension, isDirectory);

    return {
      name: baseName,
      path: fullPath,
      extension,
      isDirectory,
      isSymlink,
      isHidden: baseName.startsWith('.'),
      size: isDirectory ? 0 : stat.size,
      createdAt: stat.birthtimeMs || stat.ctimeMs,
      modifiedAt: stat.mtimeMs,
      accessedAt: stat.atimeMs,
      category,
      kindLabel,
      permissions: formatPermissions(stat.mode),
    };
  } catch {
    return null;
  }
}

export function getAppEnvironment(): AppEnvironment {
  const homeDir = os.homedir();
  const candidates: Array<{ id: string; name: string; path: string; icon: string }> = [
    { id: 'home', name: path.basename(homeDir) || 'Home', path: homeDir, icon: 'home' },
    { id: 'desktop', name: 'Desktop', path: path.join(homeDir, 'Desktop'), icon: 'monitor' },
    { id: 'documents', name: 'Documents', path: path.join(homeDir, 'Documents'), icon: 'file-text' },
    { id: 'downloads', name: 'Downloads', path: path.join(homeDir, 'Downloads'), icon: 'download' },
    { id: 'applications', name: 'Applications', path: '/Applications', icon: 'grid' },
    { id: 'pictures', name: 'Pictures', path: path.join(homeDir, 'Pictures'), icon: 'image' },
    { id: 'music', name: 'Music', path: path.join(homeDir, 'Music'), icon: 'music' },
    { id: 'movies', name: 'Movies', path: path.join(homeDir, 'Movies'), icon: 'film' },
  ];

  // Add Developer or Sites folder if present
  const devPaths = [
    { id: 'developer', name: 'Developer', path: path.join(homeDir, 'Developer'), icon: 'code' },
    { id: 'sites', name: 'Sites', path: path.join(homeDir, 'Sites'), icon: 'code' },
  ];
  for (const d of devPaths) {
    if (existsSync(d.path)) {
      candidates.push(d);
    }
  }

  const favorites: SidebarLocation[] = candidates
    .map((c) => ({ ...c, exists: existsSync(c.path) }))
    .filter((c) => c.exists);

  return {
    homeDir,
    username: os.userInfo().username,
    platform: process.platform,
    arch: process.arch,
    version: app.getVersion(),
    favorites,
  };
}

export async function listDirectory(dirPath: string, showHidden: boolean): Promise<DirectoryListing> {
  const resolved = path.resolve(dirPath.replace(/^~(?=$|\/)/, os.homedir()));
  const dirents = await fs.readdir(resolved, { withFileTypes: true });

  let hiddenCount = 0;
  const visibleNames: string[] = [];

  for (const dirent of dirents) {
    const isHidden = dirent.name.startsWith('.');
    if (isHidden) {
      hiddenCount++;
      if (!showHidden) continue;
    }
    visibleNames.push(dirent.name);
  }

  const results = await Promise.all(
    visibleNames.map((name) => buildFileEntry(path.join(resolved, name), name))
  );

  const entries = results.filter((e): e is FileEntry => e !== null);
  const parent = path.dirname(resolved);
  const parentPath = parent === resolved ? null : parent;

  return {
    path: resolved,
    parentPath,
    entries,
    totalCount: entries.length,
    hiddenCount,
  };
}

export async function getVolumes(): Promise<VolumeInfo[]> {
  const volumes: VolumeInfo[] = [];

  const getDiskStats = async (mountPath: string): Promise<{ total: number; free: number; used: number }> => {
    try {
      const { stdout } = await execFileAsync('df', ['-k', mountPath], { timeout: 2500 });
      const lines = stdout.trim().split('\n');
      if (lines.length >= 2) {
        const parts = lines[1].trim().split(/\s+/);
        const total = Number(parts[1]) * 1024;
        const used = Number(parts[2]) * 1024;
        const free = Number(parts[3]) * 1024;
        if (!Number.isNaN(total) && total > 0) {
          return { total, free, used };
        }
      }
    } catch {
      // Fallback
    }
    return { total: 0, free: 0, used: 0 };
  };

  if (process.platform === 'darwin') {
    const dataMount = existsSync('/System/Volumes/Data') ? '/System/Volumes/Data' : '/';
    const rootStats = await getDiskStats(dataMount);
    volumes.push({
      name: 'Macintosh HD',
      path: '/',
      totalBytes: rootStats.total,
      freeBytes: rootStats.free,
      usedBytes: rootStats.used,
      isInternal: true,
    });

    try {
      const entries = await fs.readdir('/Volumes', { withFileTypes: true });
      for (const entry of entries) {
        if (entry.name.startsWith('.')) continue;
        const volPath = path.join('/Volumes', entry.name);
        try {
          const real = await fs.realpath(volPath);
          if (real === '/') {
            volumes[0].name = entry.name;
            continue;
          }
          const stats = await getDiskStats(volPath);
          volumes.push({
            name: entry.name,
            path: volPath,
            totalBytes: stats.total,
            freeBytes: stats.free,
            usedBytes: stats.used,
            isInternal: false,
          });
        } catch {
          // Skip inaccessible volumes
        }
      }
    } catch {
      // Ignore
    }
  } else {
    const rootStats = await getDiskStats('/');
    volumes.push({
      name: 'System',
      path: '/',
      totalBytes: rootStats.total,
      freeBytes: rootStats.free,
      usedBytes: rootStats.used,
      isInternal: true,
    });
  }

  return volumes;
}

async function getMacOSMetadata(filePath: string): Promise<Record<string, string>> {
  if (process.platform !== 'darwin') return {};
  const attrs = [
    'kMDItemPixelWidth',
    'kMDItemPixelHeight',
    'kMDItemColorSpace',
    'kMDItemAcquisitionMake',
    'kMDItemAcquisitionModel',
    'kMDItemFNumber',
    'kMDItemISOSpeed',
    'kMDItemExposureTimeSeconds',
    'kMDItemDurationSeconds',
    'kMDItemAudioBitRate',
    'kMDItemNumberOfPages',
    'kMDItemContentTypeTree',
  ];
  try {
    const args = attrs.flatMap((a) => ['-name', a]);
    args.push(filePath);
    const { stdout } = await execFileAsync('mdls', args, { timeout: 1500 });
    const raw: Record<string, string> = {};
    for (const line of stdout.split('\n')) {
      const match = line.match(/^(\w+)\s*=\s*(.+)$/);
      if (!match) continue;
      const key = match[1];
      const val = match[2].trim().replace(/^"|"$/g, '');
      if (val && val !== '(null)' && !val.startsWith('(')) {
        raw[key] = val;
      }
    }

    const meta: Record<string, string> = {};
    if (raw.kMDItemPixelWidth && raw.kMDItemPixelHeight) {
      meta['Dimensions'] = `${raw.kMDItemPixelWidth} × ${raw.kMDItemPixelHeight}`;
    }
    if (raw.kMDItemColorSpace) meta['Color Space'] = raw.kMDItemColorSpace;
    if (raw.kMDItemAcquisitionMake || raw.kMDItemAcquisitionModel) {
      meta['Camera'] = [raw.kMDItemAcquisitionMake, raw.kMDItemAcquisitionModel].filter(Boolean).join(' ');
    }
    if (raw.kMDItemFNumber) meta['Aperture'] = `ƒ/${Number(raw.kMDItemFNumber).toFixed(1)}`;
    if (raw.kMDItemISOSpeed) meta['ISO'] = raw.kMDItemISOSpeed;
    if (raw.kMDItemExposureTimeSeconds) {
      const exp = Number(raw.kMDItemExposureTimeSeconds);
      meta['Shutter'] = exp < 1 && exp > 0 ? `1/${Math.round(1 / exp)}s` : `${exp}s`;
    }
    if (raw.kMDItemDurationSeconds) {
      const secs = Math.round(Number(raw.kMDItemDurationSeconds));
      const m = Math.floor(secs / 60);
      const s = secs % 60;
      meta['Duration'] = `${m}:${String(s).padStart(2, '0')}`;
    }
    if (raw.kMDItemAudioBitRate) {
      meta['Bit Rate'] = `${Math.round(Number(raw.kMDItemAudioBitRate) / 1000)} kbps`;
    }
    if (raw.kMDItemNumberOfPages) meta['Pages'] = raw.kMDItemNumberOfPages;
    return meta;
  } catch {
    return {};
  }
}

export async function getFilePreview(filePath: string): Promise<FilePreviewData> {
  const entry = await buildFileEntry(filePath);
  if (!entry) {
    throw new Error('File not found or inaccessible');
  }

  const metadata: Record<string, string> = {
    Kind: entry.kindLabel,
    Permissions: entry.permissions,
  };

  if (entry.isDirectory) {
    let folderItemCount = 0;
    try {
      const items = await fs.readdir(filePath);
      folderItemCount = items.filter((n) => !n.startsWith('.')).length;
      metadata['Items'] = `${folderItemCount} items`;
    } catch {
      metadata['Items'] = 'Restricted';
    }
    return {
      path: filePath,
      kind: 'folder',
      metadata,
      folderItemCount,
    };
  }

  const encodedPath = encodeURIComponent(filePath);
  const mediaUrl = `files-media://local?path=${encodedPath}`;
  const macMeta = await getMacOSMetadata(filePath);
  Object.assign(metadata, macMeta);

  if (entry.category === 'image') {
    return { path: filePath, kind: 'image', mediaUrl, metadata };
  }
  if (entry.category === 'video') {
    return { path: filePath, kind: 'video', mediaUrl, metadata };
  }
  if (entry.category === 'audio') {
    return { path: filePath, kind: 'audio', mediaUrl, metadata };
  }
  if (entry.category === 'pdf') {
    return { path: filePath, kind: 'pdf', mediaUrl, metadata };
  }

  const isTextLike =
    entry.category === 'code' ||
    entry.category === 'markdown' ||
    entry.extension === 'txt' ||
    entry.extension === 'csv' ||
    entry.extension === 'svg';

  if (isTextLike) {
    const MAX_BYTES = 192 * 1024;
    const handle = await fs.open(filePath, 'r');
    try {
      const buffer = Buffer.alloc(Math.min(entry.size, MAX_BYTES));
      const { bytesRead } = await handle.read(buffer, 0, buffer.length, 0);
      const slice = buffer.subarray(0, bytesRead);
      // Detect binary null bytes
      if (slice.includes(0)) {
        return { path: filePath, kind: 'binary', metadata };
      }
      const textContent = slice.toString('utf8');
      const lineCount = textContent.split('\n').length;
      const truncated = entry.size > MAX_BYTES;
      metadata['Lines'] = truncated ? `${lineCount}+` : `${lineCount}`;

      return {
        path: filePath,
        kind: entry.category === 'markdown' ? 'markdown' : 'code',
        textContent,
        language: CODE_LANG_MAP[entry.extension] || 'Plain Text',
        truncated,
        lineCount,
        metadata,
      };
    } finally {
      await handle.close();
    }
  }

  return { path: filePath, kind: 'binary', metadata };
}

export async function analyzeFolderSize(dirPath: string, maxDepth = 6): Promise<FolderSizeReport> {
  const startTime = Date.now();
  const MAX_TIME_MS = 4500;
  const MAX_NODES = 35000;
  let scannedNodes = 0;
  let partial = false;
  let totalFiles = 0;
  let totalFolders = 0;

  async function calcDirSize(target: string, depth: number): Promise<{ size: number; files: number }> {
    if (depth > maxDepth || scannedNodes > MAX_NODES || Date.now() - startTime > MAX_TIME_MS) {
      partial = true;
      return { size: 0, files: 0 };
    }
    let size = 0;
    let files = 0;
    let dirents;
    try {
      dirents = await fs.readdir(target, { withFileTypes: true });
    } catch {
      return { size: 0, files: 0 };
    }

    for (const d of dirents) {
      if (scannedNodes > MAX_NODES || Date.now() - startTime > MAX_TIME_MS) {
        partial = true;
        break;
      }
      scannedNodes++;
      const full = path.join(target, d.name);
      if (d.isSymbolicLink()) continue;
      if (d.isDirectory()) {
        totalFolders++;
        const sub = await calcDirSize(full, depth + 1);
        size += sub.size;
        files += sub.files;
      } else {
        try {
          const st = await fs.lstat(full);
          size += st.size;
          files++;
          totalFiles++;
        } catch {
          // ignore
        }
      }
    }
    return { size, files };
  }

  const topDirents = await fs.readdir(dirPath, { withFileTypes: true });
  const rawItems: Array<{ name: string; path: string; isDirectory: boolean; size: number; fileCount: number }> = [];

  for (const d of topDirents) {
    const full = path.join(dirPath, d.name);
    if (d.isSymbolicLink()) continue;
    if (d.isDirectory()) {
      totalFolders++;
      const sub = await calcDirSize(full, 1);
      rawItems.push({ name: d.name, path: full, isDirectory: true, size: sub.size, fileCount: sub.files });
    } else {
      try {
        const st = await fs.lstat(full);
        totalFiles++;
        rawItems.push({ name: d.name, path: full, isDirectory: false, size: st.size, fileCount: 1 });
      } catch {
        // ignore
      }
    }
  }

  const totalSize = rawItems.reduce((sum, item) => sum + item.size, 0);
  rawItems.sort((a, b) => b.size - a.size);

  const items: FolderSizeItem[] = rawItems.slice(0, 40).map((item) => ({
    ...item,
    percentage: totalSize > 0 ? (item.size / totalSize) * 100 : 0,
  }));

  return {
    rootPath: dirPath,
    totalSize,
    totalFiles,
    totalFolders,
    items,
    elapsedMs: Date.now() - startTime,
    partial,
  };
}

async function getUniquePath(destPath: string): Promise<string> {
  if (!existsSync(destPath)) return destPath;
  const dir = path.dirname(destPath);
  const ext = path.extname(destPath);
  const base = path.basename(destPath, ext);
  let counter = 2;
  while (true) {
    const candidate = path.join(dir, `${base} ${counter}${ext}`);
    if (!existsSync(candidate)) return candidate;
    counter++;
  }
}

export async function createFolder(parentPath: string, name: string): Promise<FileEntry> {
  const sanitized = name.trim().replace(/[/\\]/g, '');
  if (!sanitized) throw new Error('Folder name cannot be empty');
  const target = await getUniquePath(path.join(parentPath, sanitized));
  await fs.mkdir(target, { recursive: false });
  const entry = await buildFileEntry(target);
  if (!entry) throw new Error('Failed to stat created folder');
  return entry;
}

export async function createFile(parentPath: string, name: string): Promise<FileEntry> {
  const sanitized = name.trim().replace(/[/\\]/g, '');
  if (!sanitized) throw new Error('File name cannot be empty');
  const target = await getUniquePath(path.join(parentPath, sanitized));
  await fs.writeFile(target, '', 'utf8');
  const entry = await buildFileEntry(target);
  if (!entry) throw new Error('Failed to stat created file');
  return entry;
}

export async function renameItem(oldPath: string, newName: string): Promise<FileEntry> {
  const sanitized = newName.trim().replace(/[/\\]/g, '');
  if (!sanitized) throw new Error('Name cannot be empty');
  const dir = path.dirname(oldPath);
  const newPath = path.join(dir, sanitized);
  if (oldPath !== newPath && existsSync(newPath) && oldPath.toLowerCase() !== newPath.toLowerCase()) {
    throw new Error(`"${sanitized}" already exists in this folder`);
  }
  await fs.rename(oldPath, newPath);
  const entry = await buildFileEntry(newPath);
  if (!entry) throw new Error('Failed to stat renamed item');
  return entry;
}

export async function batchRename(operations: BatchRenameOperation[]): Promise<BatchRenameResult> {
  const succeeded: BatchRenameOperation[] = [];
  const failed: Array<{ oldPath: string; newPath: string; error: string }> = [];

  // Two-phase rename to avoid collisions when swapping names
  const tempMoves: Array<{ tempPath: string; op: BatchRenameOperation }> = [];
  const stamp = Date.now();

  for (let i = 0; i < operations.length; i++) {
    const op = operations[i];
    if (op.oldPath === op.newPath) continue;
    const tempPath = path.join(path.dirname(op.oldPath), `.files_tmp_rename_${stamp}_${i}_${path.basename(op.oldPath)}`);
    try {
      await fs.rename(op.oldPath, tempPath);
      tempMoves.push({ tempPath, op });
    } catch (err) {
      failed.push({ oldPath: op.oldPath, newPath: op.newPath, error: String(err) });
    }
  }

  for (const { tempPath, op } of tempMoves) {
    try {
      if (existsSync(op.newPath)) {
        // Restore original on collision
        await fs.rename(tempPath, op.oldPath);
        failed.push({ oldPath: op.oldPath, newPath: op.newPath, error: 'Target already exists' });
        continue;
      }
      await fs.rename(tempPath, op.newPath);
      succeeded.push(op);
    } catch (err) {
      try {
        await fs.rename(tempPath, op.oldPath);
      } catch {
        // best effort rollback
      }
      failed.push({ oldPath: op.oldPath, newPath: op.newPath, error: String(err) });
    }
  }

  return { succeeded, failed };
}

export async function copyItems(sources: string[], destinationDir: string): Promise<string[]> {
  await fs.mkdir(destinationDir, { recursive: true });
  const created: string[] = [];
  for (const src of sources) {
    const base = path.basename(src);
    const dest = await getUniquePath(path.join(destinationDir, base));
    await fs.cp(src, dest, { recursive: true, preserveTimestamps: true });
    created.push(dest);
  }
  return created;
}

export async function moveItems(sources: string[], destinationDir: string): Promise<string[]> {
  await fs.mkdir(destinationDir, { recursive: true });
  const moved: string[] = [];
  for (const src of sources) {
    if (path.dirname(src) === destinationDir) continue;
    const base = path.basename(src);
    const dest = await getUniquePath(path.join(destinationDir, base));
    try {
      await fs.rename(src, dest);
    } catch {
      // Cross-device move fallback
      await fs.cp(src, dest, { recursive: true, preserveTimestamps: true });
      await fs.rm(src, { recursive: true, force: true });
    }
    moved.push(dest);
  }
  return moved;
}

export async function duplicateItems(paths: string[]): Promise<string[]> {
  const created: string[] = [];
  for (const src of paths) {
    const dir = path.dirname(src);
    const ext = path.extname(src);
    const base = path.basename(src, ext);
    const dest = await getUniquePath(path.join(dir, `${base} copy${ext}`));
    await fs.cp(src, dest, { recursive: true, preserveTimestamps: true });
    created.push(dest);
  }
  return created;
}

export async function trashItems(paths: string[]): Promise<void> {
  for (const p of paths) {
    await shell.trashItem(p);
  }
}

export async function searchInDirectory(
  rootPath: string,
  query: string,
  showHidden: boolean
): Promise<FileEntry[]> {
  const trimmed = query.trim().toLowerCase();
  if (!trimmed) return [];

  const results: FileEntry[] = [];
  const MAX_RESULTS = 150;
  const MAX_DEPTH = 8;
  const startTime = Date.now();
  const MAX_TIME = 3500;

  async function walk(dir: string, depth: number): Promise<void> {
    if (depth > MAX_DEPTH || results.length >= MAX_RESULTS || Date.now() - startTime > MAX_TIME) return;
    let dirents;
    try {
      dirents = await fs.readdir(dir, { withFileTypes: true });
    } catch {
      return;
    }

    for (const d of dirents) {
      if (results.length >= MAX_RESULTS || Date.now() - startTime > MAX_TIME) return;
      if (!showHidden && d.name.startsWith('.')) continue;
      if (d.name === 'node_modules' || d.name === '.git' || d.name.endsWith('.app')) continue;

      const full = path.join(dir, d.name);
      if (d.name.toLowerCase().includes(trimmed)) {
        const entry = await buildFileEntry(full, d.name);
        if (entry) results.push(entry);
      }
      if (d.isDirectory() && !d.isSymbolicLink()) {
        await walk(full, depth + 1);
      }
    }
  }

  await walk(rootPath, 0);
  return results;
}

export async function openTerminalAt(dirPath: string): Promise<void> {
  if (process.platform === 'darwin') {
    await execFileAsync('open', ['-a', 'Terminal', dirPath]);
  }
}

export async function isReadable(targetPath: string): Promise<boolean> {
  try {
    await fs.access(targetPath, fsConstants.R_OK);
    return true;
  } catch {
    return false;
  }
}

const folderSizeCache = new Map<string, { size: number; ts: number }>();
const FOLDER_SIZE_TTL = 45_000;

export async function getFolderSizes(folderPaths: string[]): Promise<Record<string, number>> {
  const result: Record<string, number> = {};
  const now = Date.now();
  const toCompute: string[] = [];

  for (const p of folderPaths.slice(0, 80)) {
    const cached = folderSizeCache.get(p);
    if (cached && now - cached.ts < FOLDER_SIZE_TTL) {
      result[p] = cached.size;
    } else {
      toCompute.push(p);
    }
  }

  if (toCompute.length === 0) return result;

  // Run in batches of 8 using fast APFS `du -sk`
  const BATCH = 8;
  for (let i = 0; i < toCompute.length; i += BATCH) {
    const chunk = toCompute.slice(i, i + BATCH);
    await Promise.all(
      chunk.map(async (folderPath) => {
        try {
          const { stdout } = await execFileAsync('du', ['-sk', folderPath], { timeout: 2200 });
          const kb = parseInt(stdout.trim().split(/\s+/)[0], 10);
          if (!Number.isNaN(kb)) {
            const bytes = kb * 1024;
            folderSizeCache.set(folderPath, { size: bytes, ts: Date.now() });
            result[folderPath] = bytes;
          }
        } catch {
          // Skip folders that time out or lack permission
        }
      })
    );
  }

  return result;
}

export async function getGitStatus(dirPath: string): Promise<GitRepoStatus | null> {
  try {
    const { stdout: branchOut } = await execFileAsync(
      'git',
      ['-C', dirPath, 'rev-parse', '--abbrev-ref', 'HEAD'],
      { timeout: 700 }
    );
    const branch = branchOut.trim();
    if (!branch) return null;

    let dirtyCount = 0;
    try {
      const { stdout: statusOut } = await execFileAsync(
        'git',
        ['-C', dirPath, 'status', '--porcelain', '-u'],
        { timeout: 900 }
      );
      dirtyCount = statusOut
        .split('\n')
        .map((l) => l.trim())
        .filter(Boolean).length;
    } catch {
      // ignore
    }

    let repoRoot: string | undefined;
    try {
      const { stdout: rootOut } = await execFileAsync(
        'git',
        ['-C', dirPath, 'rev-parse', '--show-toplevel'],
        { timeout: 600 }
      );
      repoRoot = rootOut.trim() || undefined;
    } catch {
      // ignore
    }

    return { isRepo: true, branch, dirtyCount, repoRoot };
  } catch {
    return null;
  }
}
