import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import type { FileCategory, OpenWithApp } from '../shared/types';

const execFileAsync = promisify(execFile);

interface AppCandidate {
  name: string;
  bundleName: string; // e.g. "Cursor.app"
  roles: Array<FileCategory | 'terminal' | 'browser' | 'any'>;
}

const KNOWN_APPS: AppCandidate[] = [
  // Developer Editors & IDEs (prioritized for developers)
  { name: 'Cursor', bundleName: 'Cursor.app', roles: ['code', 'markdown', 'folder', 'other'] },
  { name: 'Visual Studio Code', bundleName: 'Visual Studio Code.app', roles: ['code', 'markdown', 'folder', 'other'] },
  { name: 'Zed', bundleName: 'Zed.app', roles: ['code', 'markdown', 'folder', 'other'] },
  { name: 'Antigravity', bundleName: 'Antigravity.app', roles: ['code', 'markdown', 'folder'] },
  { name: 'Xcode', bundleName: 'Xcode.app', roles: ['code', 'folder'] },
  { name: 'Sublime Text', bundleName: 'Sublime Text.app', roles: ['code', 'markdown', 'other'] },
  { name: 'WebStorm', bundleName: 'WebStorm.app', roles: ['code', 'folder'] },
  { name: 'IntelliJ IDEA', bundleName: 'IntelliJ IDEA.app', roles: ['code', 'folder'] },
  { name: 'PyCharm', bundleName: 'PyCharm.app', roles: ['code', 'folder'] },
  { name: 'GoLand', bundleName: 'GoLand.app', roles: ['code', 'folder'] },
  { name: 'Nova', bundleName: 'Nova.app', roles: ['code', 'folder'] },
  { name: 'BBEdit', bundleName: 'BBEdit.app', roles: ['code', 'markdown', 'other'] },
  { name: 'TextEdit', bundleName: 'TextEdit.app', roles: ['code', 'markdown', 'document', 'other'] },

  // Terminals (for folders)
  { name: 'Ghostty', bundleName: 'Ghostty.app', roles: ['folder', 'terminal'] },
  { name: 'Warp', bundleName: 'Warp.app', roles: ['folder', 'terminal'] },
  { name: 'iTerm', bundleName: 'iTerm.app', roles: ['folder', 'terminal'] },
  { name: 'Terminal', bundleName: 'Terminal.app', roles: ['folder', 'terminal'] },

  // Markdown & Notes
  { name: 'Obsidian', bundleName: 'Obsidian.app', roles: ['markdown', 'folder'] },
  { name: 'Typora', bundleName: 'Typora.app', roles: ['markdown'] },
  { name: 'iA Writer', bundleName: 'iA Writer.app', roles: ['markdown', 'document'] },

  // Images & Design
  { name: 'Preview', bundleName: 'Preview.app', roles: ['image', 'pdf'] },
  { name: 'Figma', bundleName: 'Figma.app', roles: ['image'] },
  { name: 'Pixelmator Pro', bundleName: 'Pixelmator Pro.app', roles: ['image'] },
  { name: 'Adobe Photoshop', bundleName: 'Adobe Photoshop 2025.app', roles: ['image'] },
  { name: 'Sketch', bundleName: 'Sketch.app', roles: ['image'] },

  // Video & Audio
  { name: 'IINA', bundleName: 'IINA.app', roles: ['video', 'audio'] },
  { name: 'VLC', bundleName: 'VLC.app', roles: ['video', 'audio'] },
  { name: 'QuickTime Player', bundleName: 'QuickTime Player.app', roles: ['video', 'audio'] },
  { name: 'Music', bundleName: 'Music.app', roles: ['audio'] },

  // Browsers (great for HTML, SVG, PDF, images)
  { name: 'Arc', bundleName: 'Arc.app', roles: ['pdf', 'image', 'browser'] },
  { name: 'Google Chrome', bundleName: 'Google Chrome.app', roles: ['pdf', 'image', 'browser'] },
  { name: 'Safari', bundleName: 'Safari.app', roles: ['pdf', 'image', 'browser'] },

  // Archives
  { name: 'The Unarchiver', bundleName: 'The Unarchiver.app', roles: ['archive'] },
  { name: 'Keka', bundleName: 'Keka.app', roles: ['archive'] },
  { name: 'Archive Utility', bundleName: 'Archive Utility.app', roles: ['archive'] },
];

let installedCache: Array<AppCandidate & { appPath: string }> | null = null;
let installedCachedAt = 0;

function discoverInstalledApps(): Array<AppCandidate & { appPath: string }> {
  const now = Date.now();
  if (installedCache && now - installedCachedAt < 60_000) {
    return installedCache;
  }

  const searchDirs = [
    '/Applications',
    '/System/Applications',
    '/System/Applications/Utilities',
    '/System/Library/CoreServices/Applications',
    path.join(os.homedir(), 'Applications'),
  ];

  const found: Array<AppCandidate & { appPath: string }> = [];

  for (const candidate of KNOWN_APPS) {
    for (const dir of searchDirs) {
      const full = path.join(dir, candidate.bundleName);
      if (fs.existsSync(full)) {
        found.push({ ...candidate, appPath: full });
        break;
      }
    }
  }

  installedCache = found;
  installedCachedAt = now;
  return found;
}

export async function getOpenWithApps(
  targetPath: string,
  category: FileCategory,
  isDirectory: boolean
): Promise<OpenWithApp[]> {
  if (process.platform !== 'darwin') return [];

  const installed = discoverInstalledApps();
  const ext = path.extname(targetPath).slice(1).toLowerCase();

  const matches = installed.filter((app) => {
    if (isDirectory) {
      return app.roles.includes('folder');
    }
    if (ext === 'html' || ext === 'htm' || ext === 'svg') {
      return app.roles.includes('code') || app.roles.includes('browser') || app.roles.includes('image');
    }
    return app.roles.includes(category);
  });

  // Deduplicate and cap to top 8 most relevant apps
  const seen = new Set<string>();
  const result: OpenWithApp[] = [];
  for (const m of matches) {
    if (seen.has(m.appPath)) continue;
    seen.add(m.appPath);
    result.push({ name: m.name, appPath: m.appPath });
    if (result.length >= 8) break;
  }

  return result;
}

export async function openWithApp(targetPath: string, appPath: string): Promise<void> {
  if (process.platform === 'darwin') {
    await execFileAsync('open', ['-a', appPath, targetPath]);
  }
}
