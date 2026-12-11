import fs from 'node:fs/promises';
import { createReadStream, existsSync } from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { spawn, type ChildProcess } from 'node:child_process';
import type { BrowserWindow } from 'electron';
import type { ProjectInfo, ProjectScript } from '../shared/types';

const activeRuns = new Map<string, ChildProcess>();
let runCounter = 1;

export async function getProjectInfo(dirPath: string): Promise<ProjectInfo | null> {
  const pkgPath = path.join(dirPath, 'package.json');
  if (existsSync(pkgPath)) {
    try {
      const raw = await fs.readFile(pkgPath, 'utf8');
      const pkg = JSON.parse(raw) as { name?: string; scripts?: Record<string, string> };
      const preferredOrder = ['dev', 'start', 'build', 'test', 'lint', 'typecheck', 'format'];
      const scriptEntries = Object.entries(pkg.scripts || {});
      scriptEntries.sort(([a], [b]) => {
        const ia = preferredOrder.indexOf(a);
        const ib = preferredOrder.indexOf(b);
        if (ia !== -1 && ib !== -1) return ia - ib;
        if (ia !== -1) return -1;
        if (ib !== -1) return 1;
        return a.localeCompare(b);
      });

      // Detect package manager
      const runner = existsSync(path.join(dirPath, 'pnpm-lock.yaml'))
        ? 'pnpm'
        : existsSync(path.join(dirPath, 'yarn.lock'))
        ? 'yarn'
        : existsSync(path.join(dirPath, 'bun.lockb')) || existsSync(path.join(dirPath, 'bun.lock'))
        ? 'bun'
        : 'npm run';

      const scripts: ProjectScript[] = scriptEntries.slice(0, 6).map(([name]) => ({
        name,
        command: runner === 'npm run' ? `npm run ${name}` : `${runner} ${name}`,
      }));

      return {
        kind: 'node',
        label: 'Node',
        name: pkg.name || path.basename(dirPath),
        scripts,
      };
    } catch {
      return { kind: 'node', label: 'Node', name: path.basename(dirPath), scripts: [] };
    }
  }

  if (existsSync(path.join(dirPath, 'Cargo.toml'))) {
    return {
      kind: 'rust',
      label: 'Rust',
      name: path.basename(dirPath),
      scripts: [
        { name: 'build', command: 'cargo build' },
        { name: 'test', command: 'cargo test' },
        { name: 'run', command: 'cargo run' },
      ],
    };
  }

  if (existsSync(path.join(dirPath, 'Package.swift'))) {
    return {
      kind: 'swift',
      label: 'Swift',
      name: path.basename(dirPath),
      scripts: [
        { name: 'build', command: 'swift build' },
        { name: 'test', command: 'swift test' },
        { name: 'run', command: 'swift run' },
      ],
    };
  }

  if (existsSync(path.join(dirPath, 'go.mod'))) {
    return {
      kind: 'go',
      label: 'Go',
      name: path.basename(dirPath),
      scripts: [
        { name: 'build', command: 'go build ./...' },
        { name: 'test', command: 'go test ./...' },
      ],
    };
  }

  if (existsSync(path.join(dirPath, 'pubspec.yaml'))) {
    return {
      kind: 'flutter',
      label: 'Flutter',
      name: path.basename(dirPath),
      scripts: [
        { name: 'pub get', command: 'flutter pub get' },
        { name: 'test', command: 'flutter test' },
      ],
    };
  }

  if (existsSync(path.join(dirPath, 'pyproject.toml')) || existsSync(path.join(dirPath, 'requirements.txt'))) {
    return {
      kind: 'python',
      label: 'Python',
      name: path.basename(dirPath),
      scripts: [
        { name: 'pytest', command: 'pytest' },
      ],
    };
  }

  if (existsSync(path.join(dirPath, 'Makefile'))) {
    return {
      kind: 'make',
      label: 'Make',
      name: path.basename(dirPath),
      scripts: [{ name: 'make', command: 'make' }],
    };
  }

  if (existsSync(path.join(dirPath, 'docker-compose.yml')) || existsSync(path.join(dirPath, 'compose.yaml'))) {
    return {
      kind: 'docker',
      label: 'Docker',
      name: path.basename(dirPath),
      scripts: [
        { name: 'ps', command: 'docker compose ps' },
        { name: 'up', command: 'docker compose up -d' },
      ],
    };
  }

  return null;
}

export async function getFileSha256(filePath: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const hash = crypto.createHash('sha256');
    const stream = createReadStream(filePath);
    stream.on('data', (chunk) => hash.update(chunk));
    stream.on('end', () => resolve(hash.digest('hex')));
    stream.on('error', reject);
  });
}

export function runShellCommand(
  win: BrowserWindow,
  cwd: string,
  command: string
): { runId: string } {
  const runId = `run_${runCounter++}`;
  const shellBin = process.env.SHELL || '/bin/zsh';

  // Ensure common macOS Homebrew / local dev paths are available in GUI Electron apps
  const extraPaths = ['/opt/homebrew/bin', '/usr/local/bin', `${process.env.HOME || ''}/.cargo/bin`, `${process.env.HOME || ''}/.local/bin`];
  const mergedPath = [...extraPaths, process.env.PATH || '/usr/bin:/bin'].join(':');

  const child = spawn(shellBin, ['-lc', command], {
    cwd,
    env: {
      ...process.env,
      PATH: mergedPath,
      FORCE_COLOR: '0',
      NO_COLOR: '1',
    },
  });

  activeRuns.set(runId, child);

  const sendChunk = (stream: 'stdout' | 'stderr' | 'system', data: string) => {
    if (!win.isDestroyed()) {
      win.webContents.send('files:command-output', { runId, stream, data });
    }
  };

  child.stdout?.on('data', (buf: Buffer) => sendChunk('stdout', buf.toString('utf8')));
  child.stderr?.on('data', (buf: Buffer) => sendChunk('stderr', buf.toString('utf8')));

  child.on('error', (err) => {
    sendChunk('stderr', `${err.message}\n`);
    activeRuns.delete(runId);
    if (!win.isDestroyed()) {
      win.webContents.send('files:command-exit', { runId, code: 1 });
    }
  });

  child.on('close', (code) => {
    activeRuns.delete(runId);
    if (!win.isDestroyed()) {
      win.webContents.send('files:command-exit', { runId, code });
    }
  });

  return { runId };
}

export function killShellCommand(runId: string): void {
  const child = activeRuns.get(runId);
  if (!child) return;
  try {
    child.kill('SIGTERM');
    setTimeout(() => {
      if (!child.killed) {
        try {
          child.kill('SIGKILL');
        } catch {
          // ignore
        }
      }
    }, 1200);
  } catch {
    // ignore
  }
  activeRuns.delete(runId);
}
