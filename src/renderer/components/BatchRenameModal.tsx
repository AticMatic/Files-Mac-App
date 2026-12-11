import React, { useMemo, useState } from 'react';
import { ArrowRight, X } from 'lucide-react';
import type { BatchRenameOperation, FileEntry } from '../../shared/types';

interface BatchRenameModalProps {
  entries: FileEntry[];
  onClose: () => void;
  onApply: (operations: BatchRenameOperation[]) => Promise<void>;
}

type RenameMode = 'replace' | 'affix' | 'sequence' | 'case';
type CaseStyle = 'lower' | 'upper' | 'title' | 'kebab' | 'snake';

function splitBaseExt(entry: FileEntry): { base: string; ext: string } {
  if (entry.isDirectory) return { base: entry.name, ext: '' };
  const idx = entry.name.lastIndexOf('.');
  if (idx <= 0) return { base: entry.name, ext: '' };
  return { base: entry.name.slice(0, idx), ext: entry.name.slice(idx) };
}

function transformCase(str: string, style: CaseStyle): string {
  const words = str
    .replace(/([a-z])([A-Z])/g, '$1 $2')
    .replace(/[_\-.]+/g, ' ')
    .trim()
    .split(/\s+/)
    .filter(Boolean);

  switch (style) {
    case 'lower':
      return str.toLowerCase();
    case 'upper':
      return str.toUpperCase();
    case 'title':
      return words.map((w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase()).join(' ');
    case 'kebab':
      return words.map((w) => w.toLowerCase()).join('-');
    case 'snake':
      return words.map((w) => w.toLowerCase()).join('_');
  }
}

export const BatchRenameModal: React.FC<BatchRenameModalProps> = ({
  entries,
  onClose,
  onApply,
}) => {
  const [mode, setMode] = useState<RenameMode>('replace');
  const [findText, setFindText] = useState('');
  const [replaceText, setReplaceText] = useState('');
  const [useRegex, setUseRegex] = useState(false);
  const [prefix, setPrefix] = useState('');
  const [suffix, setSuffix] = useState('');
  const [seqBase, setSeqBase] = useState('Item');
  const [seqStart, setSeqStart] = useState(1);
  const [seqPad, setSeqPad] = useState(3);
  const [caseStyle, setCaseStyle] = useState<CaseStyle>('kebab');
  const [submitting, setSubmitting] = useState(false);

  const previewRows = useMemo(() => {
    const rows = entries.map((entry, idx) => {
      const { base, ext } = splitBaseExt(entry);
      let nextName = entry.name;

      if (mode === 'replace') {
        if (findText) {
          try {
            if (useRegex) {
              const rx = new RegExp(findText, 'g');
              nextName = entry.name.replace(rx, replaceText);
            } else {
              nextName = entry.name.split(findText).join(replaceText);
            }
          } catch {
            nextName = entry.name;
          }
        }
      } else if (mode === 'affix') {
        nextName = `${prefix}${base}${suffix}${ext}`;
      } else if (mode === 'sequence') {
        const num = String(seqStart + idx).padStart(Math.max(1, seqPad), '0');
        nextName = `${seqBase ? `${seqBase}-` : ''}${num}${ext}`;
      } else if (mode === 'case') {
        nextName = `${transformCase(base, caseStyle)}${ext}`;
      }

      const dir = entry.path.slice(0, entry.path.length - entry.name.length);
      return {
        entry,
        oldName: entry.name,
        newName: nextName,
        newPath: `${dir}${nextName}`,
        changed: nextName !== entry.name,
      };
    });

    const seen = new Map<string, number>();
    for (const r of rows) {
      const key = r.newPath.toLowerCase();
      seen.set(key, (seen.get(key) || 0) + 1);
    }

    return rows.map((r) => ({
      ...r,
      conflict: !r.newName.trim() || (seen.get(r.newPath.toLowerCase()) || 0) > 1,
    }));
  }, [entries, mode, findText, replaceText, useRegex, prefix, suffix, seqBase, seqStart, seqPad, caseStyle]);

  const hasConflicts = previewRows.some((r) => r.conflict);
  const changedCount = previewRows.filter((r) => r.changed).length;

  const handleSubmit = async () => {
    if (hasConflicts || changedCount === 0 || submitting) return;
    setSubmitting(true);
    try {
      const ops: BatchRenameOperation[] = previewRows
        .filter((r) => r.changed)
        .map((r) => ({ oldPath: r.entry.path, newPath: r.newPath }));
      await onApply(ops);
      onClose();
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card wide" onClick={(e) => e.stopPropagation()}>
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            padding: '13px 16px',
            borderBottom: '1px solid var(--border-separator)',
          }}
        >
          <strong style={{ fontSize: 14 }}>Rename {entries.length} Items</strong>
          <button className="toolbar-btn" onClick={onClose}>
            <X size={15} />
          </button>
        </div>

        <div
          style={{
            display: 'flex',
            gap: 6,
            padding: '10px 16px',
            borderBottom: '1px solid var(--border-separator)',
          }}
        >
          {(
            [
              ['replace', 'Replace Text'],
              ['affix', 'Add Text'],
              ['sequence', 'Format'],
              ['case', 'Case'],
            ] as Array<[RenameMode, string]>
          ).map(([id, label]) => (
            <button
              key={id}
              className={`mac-btn ${mode === id ? 'primary' : ''}`}
              onClick={() => setMode(id)}
            >
              {label}
            </button>
          ))}
        </div>

        <div
          style={{
            padding: '12px 16px',
            borderBottom: '1px solid var(--border-separator)',
            display: 'flex',
            flexWrap: 'wrap',
            gap: 8,
            alignItems: 'center',
          }}
        >
          {mode === 'replace' && (
            <>
              <input
                className="inline-rename-input"
                style={{ height: 28, flex: 1, minWidth: 170 }}
                placeholder="Find"
                value={findText}
                onChange={(e) => setFindText(e.target.value)}
              />
              <input
                className="inline-rename-input"
                style={{ height: 28, flex: 1, minWidth: 170 }}
                placeholder="Replace with"
                value={replaceText}
                onChange={(e) => setReplaceText(e.target.value)}
              />
              <label style={{ display: 'flex', alignItems: 'center', gap: 5, fontSize: 12 }}>
                <input
                  type="checkbox"
                  checked={useRegex}
                  onChange={(e) => setUseRegex(e.target.checked)}
                />
                Regex
              </label>
            </>
          )}

          {mode === 'affix' && (
            <>
              <input
                className="inline-rename-input"
                style={{ height: 28, flex: 1, minWidth: 170 }}
                placeholder="Before name"
                value={prefix}
                onChange={(e) => setPrefix(e.target.value)}
              />
              <input
                className="inline-rename-input"
                style={{ height: 28, flex: 1, minWidth: 170 }}
                placeholder="After name"
                value={suffix}
                onChange={(e) => setSuffix(e.target.value)}
              />
            </>
          )}

          {mode === 'sequence' && (
            <>
              <input
                className="inline-rename-input"
                style={{ height: 28, flex: 1, minWidth: 150 }}
                placeholder="Custom format"
                value={seqBase}
                onChange={(e) => setSeqBase(e.target.value)}
              />
              <label style={{ display: 'flex', alignItems: 'center', gap: 5, fontSize: 12 }}>
                Start
                <input
                  type="number"
                  className="inline-rename-input"
                  style={{ height: 28, width: 64 }}
                  value={seqStart}
                  onChange={(e) => setSeqStart(Number(e.target.value) || 0)}
                />
              </label>
              <label style={{ display: 'flex', alignItems: 'center', gap: 5, fontSize: 12 }}>
                Padding
                <input
                  type="number"
                  min={1}
                  max={6}
                  className="inline-rename-input"
                  style={{ height: 28, width: 56 }}
                  value={seqPad}
                  onChange={(e) => setSeqPad(Math.max(1, Math.min(6, Number(e.target.value) || 1)))}
                />
              </label>
            </>
          )}

          {mode === 'case' && (
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
              {(
                [
                  ['lower', 'lowercase'],
                  ['upper', 'UPPERCASE'],
                  ['title', 'Title Case'],
                  ['kebab', 'kebab-case'],
                  ['snake', 'snake_case'],
                ] as Array<[CaseStyle, string]>
              ).map(([styleId, label]) => (
                <button
                  key={styleId}
                  className={`mac-btn ${caseStyle === styleId ? 'primary' : ''}`}
                  onClick={() => setCaseStyle(styleId)}
                >
                  {label}
                </button>
              ))}
            </div>
          )}
        </div>

        <div style={{ flex: 1, overflowY: 'auto', padding: '8px 16px', maxHeight: 280 }}>
          {previewRows.map((row) => (
            <div
              key={row.entry.path}
              style={{
                display: 'grid',
                gridTemplateColumns: '1fr 18px 1fr',
                alignItems: 'center',
                gap: 8,
                padding: '5px 0',
                borderBottom: '1px solid var(--border-separator)',
                fontSize: 12.5,
              }}
            >
              <span
                style={{
                  color: 'var(--text-secondary)',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                  whiteSpace: 'nowrap',
                }}
              >
                {row.oldName}
              </span>
              <ArrowRight size={12} style={{ color: 'var(--text-tertiary)' }} />
              <span
                style={{
                  color: row.conflict
                    ? 'var(--danger)'
                    : row.changed
                    ? 'var(--text-primary)'
                    : 'var(--text-tertiary)',
                  fontWeight: row.changed ? 500 : 400,
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                  whiteSpace: 'nowrap',
                }}
              >
                {row.newName || '(empty)'}
              </span>
            </div>
          ))}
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
          <div style={{ fontSize: 12, color: hasConflicts ? 'var(--danger)' : 'var(--text-secondary)' }}>
            {hasConflicts
              ? 'Duplicate or empty filenames'
              : `${changedCount} of ${entries.length} items will change`}
          </div>
          <div style={{ display: 'flex', gap: 8 }}>
            <button className="mac-btn" onClick={onClose}>
              Cancel
            </button>
            <button
              className="mac-btn primary"
              disabled={hasConflicts || changedCount === 0 || submitting}
              onClick={handleSubmit}
            >
              {submitting ? 'Renaming…' : 'Rename'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
