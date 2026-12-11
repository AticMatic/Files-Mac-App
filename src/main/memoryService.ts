import os from 'node:os';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { app, session } from 'electron';
import type {
  MemoryReclaimResult,
  ProcessMemoryInfo,
  SystemMemoryReport,
} from '../shared/types';

const execFileAsync = promisify(execFile);

const PROTECTED_PROCESS_NAMES = new Set([
  'kernel_task',
  'launchd',
  'WindowServer',
  'loginwindow',
  'Finder',
  'Dock',
  'SystemUIServer',
  'ControlCenter',
  'mds',
  'mds_stores',
  'Electron',
  'Files',
]);

async function getMacOSMemoryBreakdown(): Promise<{
  totalBytes: number;
  activeBytes: number;
  wiredBytes: number;
  compressedBytes: number;
  cachedBytes: number;
  freeBytes: number;
  swapUsedBytes: number;
}> {
  const totalBytes = os.totalmem();

  if (process.platform !== 'darwin') {
    const freeBytes = os.freemem();
    const activeBytes = Math.max(0, totalBytes - freeBytes);
    return {
      totalBytes,
      activeBytes,
      wiredBytes: 0,
      compressedBytes: 0,
      cachedBytes: 0,
      freeBytes,
      swapUsedBytes: 0,
    };
  }

  let pageSize = 16384; // Apple Silicon default
  const stats: Record<string, number> = {};

  try {
    const { stdout } = await execFileAsync('vm_stat', [], { timeout: 2000 });
    const pageMatch = stdout.match(/page size of (\d+) bytes/);
    if (pageMatch) pageSize = parseInt(pageMatch[1], 10);

    for (const line of stdout.split('\n')) {
      const m = line.match(/^([^:]+):\s+(\d+)\./);
      if (m) {
        stats[m[1].trim()] = parseInt(m[2], 10);
      }
    }
  } catch {
    // fallback
  }

  let swapUsedBytes = 0;
  try {
    const { stdout } = await execFileAsync('sysctl', ['-n', 'vm.swapusage'], { timeout: 1500 });
    const usedMatch = stdout.match(/used\s*=\s*([\d.]+)([KMG])/i);
    if (usedMatch) {
      const val = parseFloat(usedMatch[1]);
      const unit = usedMatch[2].toUpperCase();
      const mult = unit === 'G' ? 1024 ** 3 : unit === 'M' ? 1024 ** 2 : 1024;
      swapUsedBytes = Math.round(val * mult);
    }
  } catch {
    // ignore
  }

  const activeBytes = (stats['Pages active'] || 0) * pageSize;
  const wiredBytes = (stats['Pages wired down'] || 0) * pageSize;
  const compressedBytes = (stats['Pages occupied by compressor'] || 0) * pageSize;
  const cachedBytes =
    ((stats['File-backed pages'] || 0) +
      (stats['Pages purgeable'] || 0) +
      (stats['Pages speculative'] || 0)) *
    pageSize;
  const freeBytes = (stats['Pages free'] || 0) * pageSize;

  return {
    totalBytes,
    activeBytes,
    wiredBytes,
    compressedBytes,
    cachedBytes,
    freeBytes,
    swapUsedBytes,
  };
}

async function getTopMemoryProcesses(): Promise<ProcessMemoryInfo[]> {
  const currentUser = os.userInfo().username;
  const selfPid = process.pid;

  try {
    const { stdout } = await execFileAsync(
      'ps',
      ['-axo', 'pid=,user=,rss=,%mem=,comm='],
      { timeout: 2000 }
    );

    const grouped = new Map<string, ProcessMemoryInfo>();

    for (const line of stdout.split('\n')) {
      const trimmed = line.trim();
      if (!trimmed) continue;
      const match = trimmed.match(/^(\d+)\s+(\S+)\s+(\d+)\s+([\d.]+)\s+(.+)$/);
      if (!match) continue;

      const pid = parseInt(match[1], 10);
      const user = match[2];
      const rssKb = parseInt(match[3], 10);
      const memPercent = parseFloat(match[4]);
      const rawComm = match[5].trim();
      const name = path.basename(rawComm);

      if (rssKb < 20480) continue; // Ignore tiny processes (< 20 MB)

      const rssBytes = rssKb * 1024;
      const canTerminate =
        user === currentUser &&
        pid !== selfPid &&
        !PROTECTED_PROCESS_NAMES.has(name) &&
        !rawComm.startsWith('/System/');

      const existing = grouped.get(name);
      if (existing) {
        existing.rssBytes += rssBytes;
        existing.memPercent += memPercent;
        // Keep the highest-RSS PID as primary
      } else {
        grouped.set(name, {
          pid,
          name,
          rssBytes,
          memPercent,
          canTerminate,
        });
      }
    }

    return Array.from(grouped.values())
      .sort((a, b) => b.rssBytes - a.rssBytes)
      .slice(0, 18);
  } catch {
    return [];
  }
}

export function getAppMemoryBytes(): number {
  try {
    const metrics = app.getAppMetrics();
    const totalKb = metrics.reduce((sum, m) => sum + (m.memory?.workingSetSize || 0), 0);
    return totalKb * 1024;
  } catch {
    return process.memoryUsage().rss;
  }
}

export async function getSystemMemory(iconCacheEntries: number): Promise<SystemMemoryReport> {
  const [mem, topProcesses] = await Promise.all([
    getMacOSMemoryBreakdown(),
    getTopMemoryProcesses(),
  ]);

  const usedBytes = Math.min(
    mem.totalBytes,
    mem.activeBytes + mem.wiredBytes + mem.compressedBytes
  );
  const usedRatio = mem.totalBytes > 0 ? usedBytes / mem.totalBytes : 0;
  const pressure: 'normal' | 'warning' | 'critical' =
    usedRatio > 0.88 || mem.swapUsedBytes > 4 * 1024 ** 3
      ? 'critical'
      : usedRatio > 0.74 || mem.swapUsedBytes > 1024 ** 3
      ? 'warning'
      : 'normal';

  return {
    totalBytes: mem.totalBytes,
    usedBytes,
    activeBytes: mem.activeBytes,
    wiredBytes: mem.wiredBytes,
    compressedBytes: mem.compressedBytes,
    cachedBytes: mem.cachedBytes,
    freeBytes: Math.max(0, mem.totalBytes - usedBytes),
    swapUsedBytes: mem.swapUsedBytes,
    pressure,
    appMemoryBytes: getAppMemoryBytes(),
    iconCacheEntries,
    topProcesses,
    sampledAt: Date.now(),
  };
}

export async function reclaimAppMemory(
  clearIconCache: () => number
): Promise<MemoryReclaimResult> {
  const beforeAppBytes = getAppMemoryBytes();
  const clearedIconEntries = clearIconCache();

  try {
    await session.defaultSession.clearCache();
    await session.defaultSession.clearCodeCaches({});
  } catch {
    // ignore
  }

  const afterAppBytes = getAppMemoryBytes();
  return {
    clearedIconEntries,
    beforeAppBytes,
    afterAppBytes,
  };
}

export async function terminateProcess(pid: number): Promise<boolean> {
  if (!Number.isInteger(pid) || pid <= 1 || pid === process.pid) return false;
  const currentUser = os.userInfo().username;
  try {
    const { stdout } = await execFileAsync('ps', ['-o', 'user=,comm=', '-p', String(pid)], {
      timeout: 1500,
    });
    const trimmed = stdout.trim();
    if (!trimmed) return false;
    const [owner, ...rest] = trimmed.split(/\s+/);
    const comm = rest.join(' ');
    if (owner !== currentUser || comm.startsWith('/System/')) return false;
    process.kill(pid, 'SIGTERM');
    return true;
  } catch {
    return false;
  }
}
