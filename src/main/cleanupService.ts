import fs from 'node:fs/promises';
import { createReadStream, existsSync } from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import crypto from 'node:crypto';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { shell } from 'electron';
import type {
  CleanupCategoryId,
  CleanupCategorySummary,
  CleanupItem,
  CleanupScanReport,
  DuplicateGroup,
  DuplicateScanReport,
} from '../shared/types';

const execFileAsync = promisify(execFile);

const INSTALLER_EXTS = new Set(['dmg', 'pkg', 'iso', 'xip']);
const TEMP_EXTS = new Set(['tmp', 'temp', 'bak', 'old', 'swp', 'crdownload', 'part', 'download']);
const ARCHIVE_EXTS = new Set(['zip', 'tar', 'gz', 'tgz', 'rar', '7z', 'bz2', 'xz']);
const BUILD_ARTIFACT_DIRS = new Set([
  'node_modules',
  '.next',
  '.nuxt',
  '.turbo',
  'target',
  '.venv',
  'venv',
  'Pods',
  '.dart_tool',
  '.gradle',
]);

const PROTECTED_CACHE_PREFIXES = [
  'com.apple.bird',
  'com.apple.CloudKit',
  'com.apple.nsurlsessiond',
  'com.apple.TCC',
  'com.apple.security',
  'com.apple.accountsd',
];

const MS_PER_DAY = 86_400_000;

async function getPathSizeBytes(targetPath: string): Promise<number> {
  try {
    const st = await fs.lstat(targetPath);
    if (!st.isDirectory()) return st.size;
    const { stdout } = await execFileAsync('du', ['-sk', targetPath], { timeout: 3000 });
    const kb = parseInt(stdout.trim().split(/\s+/)[0], 10);
    return Number.isNaN(kb) ? 0 : kb * 1024;
  } catch {
    return 0;
  }
}

async function getTimestamps(targetPath: string): Promise<{
  modifiedAt: number;
  lastUsedAt: number;
  daysUnused: number;
}> {
  try {
    const st = await fs.lstat(targetPath);
    const modifiedAt = st.mtimeMs || 0;
    const lastUsedAt = Math.max(st.atimeMs || 0, modifiedAt);
    const daysUnused = lastUsedAt > 0 ? Math.max(0, Math.floor((Date.now() - lastUsedAt) / MS_PER_DAY)) : 0;
    return { modifiedAt, lastUsedAt, daysUnused };
  } catch {
    return { modifiedAt: 0, lastUsedAt: 0, daysUnused: 0 };
  }
}

export async function scanStorageCleanup(): Promise<CleanupScanReport> {
  const startTime = Date.now();
  const home = os.homedir();
  const items: CleanupItem[] = [];
  const seenPaths = new Set<string>();

  const pushItem = (item: CleanupItem) => {
    if (seenPaths.has(item.path)) return;
    seenPaths.add(item.path);
    items.push(item);
  };

  // 1. Developer Caches
  const devTargets: Array<{ name: string; rel: string; desc: string }> = [
    { name: 'Xcode DerivedData', rel: 'Library/Developer/Xcode/DerivedData', desc: 'Xcode build intermediates and indexes' },
    { name: 'Xcode CoreSimulator Caches', rel: 'Library/Developer/CoreSimulator/Caches', desc: 'iOS Simulator runtime caches' },
    { name: 'Homebrew Cache', rel: 'Library/Caches/Homebrew', desc: 'Downloaded Homebrew formula bottles' },
    { name: 'npm Cache', rel: '.npm/_cacache', desc: 'npm package download cache' },
    { name: 'Yarn Cache', rel: 'Library/Caches/Yarn', desc: 'Yarn package cache' },
    { name: 'pnpm Store', rel: 'Library/pnpm/store', desc: 'pnpm content-addressable package store' },
    { name: 'CocoaPods Cache', rel: 'Library/Caches/CocoaPods', desc: 'CocoaPods specs and pod tarballs' },
    { name: 'SwiftPM Cache', rel: 'Library/Caches/org.swift.swiftpm', desc: 'Swift Package Manager cache' },
    { name: 'Gradle Caches', rel: '.gradle/caches', desc: 'Gradle build & dependency caches' },
    { name: 'Cargo Registry Cache', rel: '.cargo/registry/cache', desc: 'Rust crate download cache' },
    { name: 'pip Cache', rel: 'Library/Caches/pip', desc: 'Python pip wheel cache' },
    { name: 'uv Cache', rel: '.cache/uv', desc: 'Python uv package cache' },
  ];

  await Promise.all(
    devTargets.map(async (t) => {
      const full = path.join(home, t.rel);
      if (!existsSync(full)) return;
      const [size, ts] = await Promise.all([getPathSizeBytes(full), getTimestamps(full)]);
      if (size < 1024 * 1024) return;
      pushItem({
        id: `dev:${full}`,
        name: t.name,
        path: full,
        category: 'dev-caches',
        size,
        ...ts,
        description: t.desc,
        isDirectory: true,
        safeToTrash: true,
      });
    })
  );

  // 2. Stale Project Build Artifacts (node_modules, target, .next, Pods, .venv...)
  const projectRoots = ['Sites', 'Developer', 'Projects', 'Code', 'Desktop', 'Documents']
    .map((d) => path.join(home, d))
    .filter((p) => existsSync(p));

  const artifactCandidates: Array<{ full: string; projectName: string; kind: string; parentPath: string }> = [];
  const walkStart = Date.now();

  async function findBuildArtifacts(dir: string, depth: number): Promise<void> {
    if (depth > 4 || artifactCandidates.length >= 60 || Date.now() - walkStart > 2200) return;
    let dirents;
    try {
      dirents = await fs.readdir(dir, { withFileTypes: true });
    } catch {
      return;
    }
    for (const d of dirents) {
      if (artifactCandidates.length >= 60 || Date.now() - walkStart > 2200) return;
      if (!d.isDirectory() || d.isSymbolicLink()) continue;
      if (d.name === '.git' || d.name.endsWith('.app')) continue;
      const full = path.join(dir, d.name);

      if (BUILD_ARTIFACT_DIRS.has(d.name)) {
        artifactCandidates.push({
          full,
          projectName: path.basename(dir),
          kind: d.name,
          parentPath: dir,
        });
        continue; // Do not recurse inside node_modules/target
      }
      if (!d.name.startsWith('.')) {
        await findBuildArtifacts(full, depth + 1);
      }
    }
  }

  for (const root of projectRoots) {
    await findBuildArtifacts(root, 0);
  }

  const sizedArtifacts = await Promise.all(
    artifactCandidates.slice(0, 45).map(async (c) => {
      const [size, parentTs] = await Promise.all([
        getPathSizeBytes(c.full),
        getTimestamps(c.parentPath),
      ]);
      return { ...c, size, ...parentTs };
    })
  );

  sizedArtifacts
    .filter((a) => a.size >= 25 * 1024 * 1024) // >= 25 MB
    .sort((a, b) => b.size - a.size)
    .slice(0, 25)
    .forEach((a) => {
      pushItem({
        id: `build:${a.full}`,
        name: `${a.projectName} / ${a.kind}`,
        path: a.full,
        category: 'stale-builds',
        size: a.size,
        modifiedAt: a.modifiedAt,
        lastUsedAt: a.lastUsedAt,
        daysUnused: a.daysUnused,
        description: `Reconstructible ${a.kind} folder`,
        isDirectory: true,
        safeToTrash: true,
      });
    });

  // 3. Application Caches (~/Library/Caches top heaviest)
  const cachesDir = path.join(home, 'Library/Caches');
  try {
    const cacheDirents = await fs.readdir(cachesDir, { withFileTypes: true });
    const cacheCandidates = cacheDirents
      .filter((d) => !d.name.startsWith('.') && !PROTECTED_CACHE_PREFIXES.some((p) => d.name.startsWith(p)))
      .map((d) => ({ name: d.name, full: path.join(cachesDir, d.name), isDir: d.isDirectory() }))
      .filter((c) => !seenPaths.has(c.full));

    const sizedCaches = await Promise.all(
      cacheCandidates.slice(0, 60).map(async (c) => {
        const [size, ts] = await Promise.all([getPathSizeBytes(c.full), getTimestamps(c.full)]);
        return { ...c, size, ...ts };
      })
    );

    sizedCaches
      .filter((c) => c.size >= 25 * 1024 * 1024)
      .sort((a, b) => b.size - a.size)
      .slice(0, 15)
      .forEach((c) => {
        pushItem({
          id: `cache:${c.full}`,
          name: c.name,
          path: c.full,
          category: 'app-caches',
          size: c.size,
          modifiedAt: c.modifiedAt,
          lastUsedAt: c.lastUsedAt,
          daysUnused: c.daysUnused,
          description: 'Application cache folder',
          isDirectory: c.isDir,
          safeToTrash: true,
        });
      });
  } catch {
    // Ignore permission errors
  }

  // 4. Diagnostic Logs & Crash Reports
  const logsDir = path.join(home, 'Library/Logs');
  try {
    const logDirents = await fs.readdir(logsDir, { withFileTypes: true });
    const sizedLogs = await Promise.all(
      logDirents
        .filter((d) => !d.name.startsWith('.'))
        .slice(0, 40)
        .map(async (d) => {
          const full = path.join(logsDir, d.name);
          const [size, ts] = await Promise.all([getPathSizeBytes(full), getTimestamps(full)]);
          return { name: d.name, full, isDir: d.isDirectory(), size, ...ts };
        })
    );

    sizedLogs
      .filter((l) => l.size >= 5 * 1024 * 1024)
      .sort((a, b) => b.size - a.size)
      .slice(0, 12)
      .forEach((l) => {
        pushItem({
          id: `log:${l.full}`,
          name: l.name,
          path: l.full,
          category: 'logs',
          size: l.size,
          modifiedAt: l.modifiedAt,
          lastUsedAt: l.lastUsedAt,
          daysUnused: l.daysUnused,
          description: 'Application diagnostic logs',
          isDirectory: l.isDir,
          safeToTrash: true,
        });
      });
  } catch {
    // Ignore
  }

  // 5. Installers, Silent Temp/Old Archives, and Dormant/Unused Large Files
  const userFolders = ['Downloads', 'Desktop', 'Documents', 'Movies', 'Pictures']
    .map((f) => path.join(home, f))
    .filter((p) => existsSync(p));

  const unusedCandidates: CleanupItem[] = [];
  const tempCandidates: CleanupItem[] = [];
  const fileScanStart = Date.now();
  let scannedFiles = 0;

  async function scanUserTree(dir: string, rootLabel: string, depth: number): Promise<void> {
    if (depth > 2 || scannedFiles > 2500 || Date.now() - fileScanStart > 1800) return;
    let dirents;
    try {
      dirents = await fs.readdir(dir, { withFileTypes: true });
    } catch {
      return;
    }

    for (const d of dirents) {
      if (scannedFiles > 2500 || Date.now() - fileScanStart > 1800) return;
      if (d.name.startsWith('.') || d.isSymbolicLink()) continue;
      const full = path.join(dir, d.name);
      if (d.isDirectory()) {
        if (!BUILD_ARTIFACT_DIRS.has(d.name) && !d.name.endsWith('.app')) {
          await scanUserTree(full, rootLabel, depth + 1);
        }
        continue;
      }

      scannedFiles++;
      try {
        const st = await fs.lstat(full);
        const ext = path.extname(d.name).slice(1).toLowerCase();
        const modifiedAt = st.mtimeMs || 0;
        const lastUsedAt = Math.max(st.atimeMs || 0, modifiedAt);
        const daysUnused = lastUsedAt > 0 ? Math.max(0, Math.floor((Date.now() - lastUsedAt) / MS_PER_DAY)) : 0;

        if (INSTALLER_EXTS.has(ext) && st.size >= 5 * 1024 * 1024) {
          pushItem({
            id: `inst:${full}`,
            name: d.name,
            path: full,
            category: 'installers',
            size: st.size,
            modifiedAt,
            lastUsedAt,
            daysUnused,
            description: `${ext.toUpperCase()} installer in ${rootLabel}`,
            isDirectory: false,
            safeToTrash: true,
          });
        } else if (TEMP_EXTS.has(ext) && st.size >= 1024 * 1024) {
          tempCandidates.push({
            id: `tmp:${full}`,
            name: d.name,
            path: full,
            category: 'temp-files',
            size: st.size,
            modifiedAt,
            lastUsedAt,
            daysUnused,
            description: `Temporary / partial file in ${rootLabel}`,
            isDirectory: false,
            safeToTrash: true,
          });
        } else if (ARCHIVE_EXTS.has(ext) && st.size >= 10 * 1024 * 1024 && daysUnused >= 14) {
          tempCandidates.push({
            id: `arch:${full}`,
            name: d.name,
            path: full,
            category: 'temp-files',
            size: st.size,
            modifiedAt,
            lastUsedAt,
            daysUnused,
            description: `Old ${ext.toUpperCase()} archive untouched for ${daysUnused}d`,
            isDirectory: false,
            safeToTrash: true,
          });
        } else if (st.size >= 25 * 1024 * 1024) {
          unusedCandidates.push({
            id: `unused:${full}`,
            name: d.name,
            path: full,
            category: 'unused-files',
            size: st.size,
            modifiedAt,
            lastUsedAt,
            daysUnused,
            description:
              daysUnused >= 30
                ? `Dormant file in ${rootLabel} (${daysUnused}d untouched)`
                : `Large file in ${rootLabel}`,
            isDirectory: false,
            safeToTrash: true,
          });
        }
      } catch {
        // ignore
      }
    }
  }

  for (const folder of userFolders) {
    await scanUserTree(folder, path.basename(folder), 0);
  }

  tempCandidates
    .sort((a, b) => b.size - a.size)
    .slice(0, 20)
    .forEach(pushItem);

  unusedCandidates
    .sort((a, b) => b.size - a.size)
    .slice(0, 30)
    .forEach(pushItem);

  // 6. Trash
  const trashDir = path.join(home, '.Trash');
  try {
    const trashDirents = await fs.readdir(trashDir, { withFileTypes: true });
    const visibleTrash = trashDirents.filter((d) => d.name !== '.DS_Store');
    const sizedTrash = await Promise.all(
      visibleTrash.slice(0, 40).map(async (d) => {
        const full = path.join(trashDir, d.name);
        const [size, ts] = await Promise.all([getPathSizeBytes(full), getTimestamps(full)]);
        return { name: d.name, full, isDir: d.isDirectory(), size, ...ts };
      })
    );
    sizedTrash
      .sort((a, b) => b.size - a.size)
      .forEach((t) => {
        pushItem({
          id: `trash:${t.full}`,
          name: t.name,
          path: t.full,
          category: 'trash',
          size: t.size,
          modifiedAt: t.modifiedAt,
          lastUsedAt: t.lastUsedAt,
          daysUnused: t.daysUnused,
          description: 'Item in Trash',
          isDirectory: t.isDir,
          safeToTrash: false,
        });
      });
  } catch {
    // Trash may require Full Disk Access on some macOS versions
  }

  items.sort((a, b) => b.size - a.size);

  const meta: Array<{ id: CleanupCategoryId; title: string; subtitle: string }> = [
    { id: 'stale-builds', title: 'Stale Builds & Deps', subtitle: 'node_modules, target, .next, Pods, .venv' },
    { id: 'dev-caches', title: 'Developer Caches', subtitle: 'Xcode, npm, Homebrew, Cargo, Gradle' },
    { id: 'app-caches', title: 'App Caches', subtitle: 'Rebuildable caches in ~/Library/Caches' },
    { id: 'unused-files', title: 'Large & Dormant Files', subtitle: 'Heavy files ≥ 25 MB ranked by size & age' },
    { id: 'temp-files', title: 'Temp & Old Archives', subtitle: 'Partial downloads, .tmp, and stale archives' },
    { id: 'installers', title: 'Installers', subtitle: 'Unused .dmg, .pkg, and .iso files' },
    { id: 'logs', title: 'Diagnostic Logs', subtitle: 'Old log files in ~/Library/Logs' },
    { id: 'trash', title: 'Trash', subtitle: 'Items waiting to be permanently emptied' },
  ];

  const categories: CleanupCategorySummary[] = meta.map((m) => {
    const matching = items.filter((i) => i.category === m.id);
    return {
      ...m,
      totalSize: matching.reduce((sum, i) => sum + i.size, 0),
      itemCount: matching.length,
    };
  });

  const totalReclaimable = items.reduce((sum, i) => sum + i.size, 0);

  return {
    categories,
    items,
    totalReclaimable,
    scannedAt: Date.now(),
    elapsedMs: Date.now() - startTime,
  };
}

async function hashFileSha256(filePath: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const hash = crypto.createHash('sha256');
    const stream = createReadStream(filePath);
    stream.on('data', (chunk) => hash.update(chunk));
    stream.on('end', () => resolve(hash.digest('hex')));
    stream.on('error', reject);
  });
}

export async function scanDuplicates(rootPath: string): Promise<DuplicateScanReport> {
  const startTime = Date.now();
  const MAX_TIME = 6000;
  const MAX_FILES = 8000;
  const MIN_SIZE = 100 * 1024;
  let visited = 0;

  const bySize = new Map<number, Array<{ name: string; path: string; modifiedAt: number }>>();

  async function walk(dir: string, depth: number): Promise<void> {
    if (depth > 5 || visited >= MAX_FILES || Date.now() - startTime > MAX_TIME) return;
    let dirents;
    try {
      dirents = await fs.readdir(dir, { withFileTypes: true });
    } catch {
      return;
    }

    for (const d of dirents) {
      if (visited >= MAX_FILES || Date.now() - startTime > MAX_TIME) return;
      if (d.name.startsWith('.')) continue;
      if (d.name === 'node_modules' || d.name === 'Library' || d.name.endsWith('.app')) continue;

      const full = path.join(dir, d.name);
      if (d.isSymbolicLink()) continue;
      if (d.isDirectory()) {
        await walk(full, depth + 1);
      } else {
        visited++;
        try {
          const st = await fs.lstat(full);
          if (st.size < MIN_SIZE) continue;
          const list = bySize.get(st.size) || [];
          list.push({ name: d.name, path: full, modifiedAt: st.mtimeMs });
          bySize.set(st.size, list);
        } catch {
          // ignore
        }
      }
    }
  }

  await walk(rootPath, 0);

  const groups: DuplicateGroup[] = [];
  for (const [size, files] of bySize.entries()) {
    if (files.length < 2) continue;
    if (Date.now() - startTime > MAX_TIME + 2500) break;

    const byHash = new Map<string, Array<{ name: string; path: string; modifiedAt: number }>>();
    for (const f of files) {
      try {
        const h = await hashFileSha256(f.path);
        const list = byHash.get(h) || [];
        list.push(f);
        byHash.set(h, list);
      } catch {
        // ignore unreadable files
      }
    }

    for (const [hash, matched] of byHash.entries()) {
      if (matched.length < 2) continue;
      matched.sort((a, b) => a.modifiedAt - b.modifiedAt);
      groups.push({
        hash,
        size,
        wastedBytes: size * (matched.length - 1),
        files: matched,
      });
    }
  }

  groups.sort((a, b) => b.wastedBytes - a.wastedBytes);
  const topGroups = groups.slice(0, 40);
  const totalWastedBytes = topGroups.reduce((sum, g) => sum + g.wastedBytes, 0);

  return {
    rootPath,
    groups: topGroups,
    totalWastedBytes,
    elapsedMs: Date.now() - startTime,
  };
}

function isSafeUserPath(targetPath: string): boolean {
  const home = path.resolve(os.homedir());
  const resolved = path.resolve(targetPath);
  if (resolved === home || resolved === '/' || !resolved.startsWith(home + path.sep)) {
    return false;
  }
  return true;
}

export async function cleanItems(
  paths: string[],
  permanent = false
): Promise<{ freedBytes: number; cleaned: number; failed: string[] }> {
  let freedBytes = 0;
  let cleaned = 0;
  const failed: string[] = [];

  for (const p of paths) {
    if (!isSafeUserPath(p)) {
      failed.push(p);
      continue;
    }
    try {
      const size = await getPathSizeBytes(p);
      if (permanent) {
        await fs.rm(p, { recursive: true, force: true });
      } else {
        await shell.trashItem(p);
      }
      freedBytes += size;
      cleaned++;
    } catch {
      failed.push(p);
    }
  }

  return { freedBytes, cleaned, failed };
}

export async function emptyTrash(): Promise<{ freedBytes: number }> {
  const trashDir = path.join(os.homedir(), '.Trash');
  let freedBytes = 0;
  try {
    const entries = await fs.readdir(trashDir);
    for (const name of entries) {
      if (name === '.DS_Store') continue;
      const full = path.join(trashDir, name);
      freedBytes += await getPathSizeBytes(full);
      await fs.rm(full, { recursive: true, force: true });
    }
  } catch {
    // Ignore
  }
  return { freedBytes };
}
