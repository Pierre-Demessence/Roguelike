import type { PBreakdownRow } from '@/mechanics/power/p-breakdown';

import { signal } from '@preact/signals';
import { Fragment } from 'preact';

/** Global dev-only toggle for the P breakdown disclosure. Persists across panels. */
export const showPowerBreakdown = signal<boolean>(false);

interface DevPowerBreakdownProps {
  rows: PBreakdownRow[];
  total: number;
}

export function DevPowerBreakdown({ rows, total }: DevPowerBreakdownProps) {
  if (!import.meta.env.DEV)
    return null;

  const expanded = showPowerBreakdown.value;

  return (
    <div style={{ color: '#888', fontSize: '0.8rem', fontStyle: 'italic', marginTop: '0.2rem' }}>
      <div style={{ alignItems: 'baseline', display: 'flex', gap: '0.5rem' }}>
        <button
          type="button"
          onClick={() => { showPowerBreakdown.value = !expanded; }}
          style={{
            background: 'transparent',
            border: 'none',
            color: '#888',
            cursor: 'pointer',
            fontFamily: 'inherit',
            fontSize: 'inherit',
            fontStyle: 'inherit',
            padding: 0,
          }}
        >
          {expanded ? '▾' : '▸'}
          {' '}
          P (dev)
        </button>
        <span style={{ color: '#bbb' }}>{total.toFixed(2)}</span>
      </div>
      {expanded && rows.length > 0 && (
        <div style={{ display: 'grid', gap: '0 0.75rem', gridTemplateColumns: 'auto 1fr', marginLeft: '1rem', marginTop: '0.15rem' }}>
          {rows.map((r, i) => (
            <Fragment key={`${r.label}-${i}`}>
              <span style={{ color: '#777' }}>{r.label}</span>
              <span style={{ color: r.value < 0 ? '#c66' : '#bbb', textAlign: 'right' }}>
                {r.value >= 0 ? '+' : ''}
                {r.value.toFixed(2)}
              </span>
            </Fragment>
          ))}
        </div>
      )}
    </div>
  );
}
