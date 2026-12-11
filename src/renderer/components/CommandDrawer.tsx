import React, { useEffect, useRef, useState } from 'react';
import { Copy, ExternalLink, Play, Square, Terminal, Trash2, X } from 'lucide-react';
import { getFolderTitle } from '../utils/format';

export interface DrawerLine {
  id: number;
  stream: 'stdout' | 'stderr' | 'system';
  text: string;
}

interface CommandDrawerProps {
  cwd: string;
  lines: DrawerLine[];
  runningRunId: string | null;
  lastExitCode: number | null;
  onRun: (command: string) => void;
  onStop: () => void;
  onClear: () => void;
  onCopyOutput: () => void;
  onOpenExternalTerminal: () => void;
  onClose: () => void;
}

export const CommandDrawer: React.FC<CommandDrawerProps> = ({
  cwd,
  lines,
  runningRunId,
  lastExitCode,
  onRun,
  onStop,
  onClear,
  onCopyOutput,
  onOpenExternalTerminal,
  onClose,
}) => {
  const [input, setInput] = useState('');
  const [history, setHistory] = useState<string[]>([]);
  const [histIdx, setHistIdx] = useState<number>(-1);
  const outputRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  useEffect(() => {
    const el = outputRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [lines.length]);

  const handleSubmit = () => {
    const cmd = input.trim();
    if (!cmd) return;
    setHistory((prev) => [cmd, ...prev.filter((c) => c !== cmd)].slice(0, 40));
    setHistIdx(-1);
    setInput('');
    onRun(cmd);
  };

  return (
    <section className="command-drawer" aria-label="Quick command runner">
      <div className="command-drawer-header">
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
          <Terminal size={13} style={{ color: 'var(--accent)', flexShrink: 0 }} />
          <span style={{ fontWeight: 550, fontSize: 12 }}>Terminal</span>
          <span
            style={{
              fontSize: 11,
              fontFamily: 'var(--font-mono)',
              color: 'var(--text-tertiary)',
              overflow: 'hidden',
              textOverflow: 'ellipsis',
              whiteSpace: 'nowrap',
            }}
            title={cwd}
          >
            {getFolderTitle(cwd)}
          </span>
          {runningRunId ? (
            <span className="cmd-status-pill running">Running…</span>
          ) : lastExitCode !== null ? (
            <span className={`cmd-status-pill ${lastExitCode === 0 ? 'ok' : 'err'}`}>
              Exit {lastExitCode}
            </span>
          ) : null}
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
          {runningRunId && (
            <button
              className="mac-btn"
              style={{ height: 22, padding: '0 8px', fontSize: 11, color: 'var(--danger)' }}
              onClick={onStop}
            >
              <Square size={10} fill="currentColor" /> Stop
            </button>
          )}
          <button className="toolbar-btn" style={{ width: 24, height: 22 }} onClick={onCopyOutput} title="Copy Output">
            <Copy size={12.5} />
          </button>
          <button className="toolbar-btn" style={{ width: 24, height: 22 }} onClick={onClear} title="Clear">
            <Trash2 size={12.5} />
          </button>
          <button
            className="toolbar-btn"
            style={{ width: 24, height: 22 }}
            onClick={onOpenExternalTerminal}
            title="Open in macOS Terminal"
          >
            <ExternalLink size={12.5} />
          </button>
          <button className="toolbar-btn" style={{ width: 24, height: 22 }} onClick={onClose} title="Close (⌘J)">
            <X size={13} />
          </button>
        </div>
      </div>

      <div ref={outputRef} className="command-drawer-output">
        {lines.length === 0 ? (
          <div style={{ color: 'var(--text-tertiary)' }}>
            Run any shell command in {cwd} (e.g. git status, npm run build, ls -la)
          </div>
        ) : (
          lines.map((l) => (
            <span key={l.id} className={`cmd-line-${l.stream}`}>
              {l.text}
            </span>
          ))
        )}
      </div>

      <div className="command-drawer-input-row">
        <span style={{ color: 'var(--accent)', fontFamily: 'var(--font-mono)', fontWeight: 600 }}>$</span>
        <input
          ref={inputRef}
          className="command-drawer-input"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Type a command and press Enter…"
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              handleSubmit();
            } else if (e.key === 'ArrowUp') {
              e.preventDefault();
              const next = Math.min(history.length - 1, histIdx + 1);
              if (history[next] !== undefined) {
                setHistIdx(next);
                setInput(history[next]);
              }
            } else if (e.key === 'ArrowDown') {
              e.preventDefault();
              const next = histIdx - 1;
              if (next < 0) {
                setHistIdx(-1);
                setInput('');
              } else {
                setHistIdx(next);
                setInput(history[next]);
              }
            }
          }}
        />
        <button
          className="toolbar-btn"
          style={{ width: 24, height: 22 }}
          onClick={handleSubmit}
          disabled={!input.trim()}
          title="Run command"
        >
          <Play size={12} />
        </button>
      </div>
    </section>
  );
};
