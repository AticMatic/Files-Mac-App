import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { app, net, shell, type BrowserWindow } from 'electron';
import type { UpdateInfo } from '../shared/types';

const REPO_OWNER = 'AticMatic';
const REPO_NAME = 'Files-Mac-App';

function compareSemver(a: string, b: string): number {
  const clean = (v: string) =>
    v
      .replace(/^v/i, '')
      .split('-')[0]
      .split('.')
      .map((n) => parseInt(n, 10) || 0);
  const pa = clean(a);
  const pb = clean(b);
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const diff = (pa[i] || 0) - (pb[i] || 0);
    if (diff !== 0) return diff;
  }
  return 0;
}

interface GitHubReleaseAsset {
  name: string;
  browser_download_url: string;
  size: number;
}

interface GitHubReleaseResponse {
  tag_name: string;
  name: string;
  body: string;
  html_url: string;
  published_at: string;
  assets: GitHubReleaseAsset[];
}

export async function checkForUpdates(): Promise<UpdateInfo> {
  const currentVersion = app.getVersion();
  const apiUrl = `https://api.github.com/repos/${REPO_OWNER}/${REPO_NAME}/releases/latest`;

  const response = await net.fetch(apiUrl, {
    headers: {
      Accept: 'application/vnd.github+json',
      'User-Agent': `Files-Mac-App/${currentVersion}`,
    },
  });

  if (!response.ok) {
    throw new Error(`GitHub update check failed (${response.status})`);
  }

  const release = (await response.json()) as GitHubReleaseResponse;
  const latestVersion = (release.tag_name || currentVersion).replace(/^v/i, '');
  const hasUpdate = compareSemver(latestVersion, currentVersion) > 0;

  // Pick the exact macOS architecture DMG (arm64 vs x64), fallback to zip
  const arch = process.arch === 'arm64' ? 'arm64' : 'x64';
  const assets = release.assets || [];
  const preferred =
    assets.find((a) => a.name.endsWith(`-${arch}.dmg`)) ||
    assets.find((a) => a.name.endsWith('.dmg')) ||
    assets.find((a) => a.name.endsWith(`-${arch}.zip`)) ||
    null;

  return {
    currentVersion,
    latestVersion,
    hasUpdate,
    releaseName: release.name || `Files v${latestVersion}`,
    releaseNotes: release.body || '',
    releaseUrl: release.html_url || `https://github.com/${REPO_OWNER}/${REPO_NAME}/releases/latest`,
    publishedAt: release.published_at || '',
    assetName: preferred?.name || null,
    downloadUrl: preferred?.browser_download_url || null,
    assetSize: preferred?.size || 0,
  };
}

export async function downloadAndOpenUpdate(
  win: BrowserWindow,
  downloadUrl: string,
  assetName: string
): Promise<{ savedPath: string }> {
  const safeName = path.basename(assetName);
  const downloadsDir = app.getPath('downloads') || path.join(os.homedir(), 'Downloads');
  const destPath = path.join(downloadsDir, safeName);

  const response = await net.fetch(downloadUrl, {
    headers: {
      'User-Agent': `Files-Mac-App/${app.getVersion()}`,
    },
  });

  if (!response.ok || !response.body) {
    throw new Error(`Download failed (${response.status})`);
  }

  const totalBytes = Number(response.headers.get('content-length') || 0);
  let receivedBytes = 0;

  const fileStream = fs.createWriteStream(destPath);
  const reader = response.body.getReader();

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (value) {
        fileStream.write(Buffer.from(value));
        receivedBytes += value.byteLength;
        if (!win.isDestroyed()) {
          const percent = totalBytes > 0 ? Math.min(100, Math.round((receivedBytes / totalBytes) * 100)) : 0;
          win.webContents.send('files:update-download-progress', {
            percent,
            receivedBytes,
            totalBytes,
          });
        }
      }
    }
  } finally {
    await new Promise<void>((resolve, reject) => {
      fileStream.end(() => resolve());
      fileStream.on('error', reject);
    });
  }

  // Open the downloaded DMG / installer directly
  await shell.openPath(destPath);
  return { savedPath: destPath };
}
