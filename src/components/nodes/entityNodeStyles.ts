import type { CSSProperties } from 'react'

// Shared styling for the entity-search nodes.

export const short = (hash: string) => hash.slice(0, 10)

export const labelCell: CSSProperties = {
  padding: '3px 6px 3px 0',
  color: 'var(--text-muted)',
  whiteSpace: 'nowrap',
  verticalAlign: 'top',
  fontWeight: 500,
}

export const valueCell: CSSProperties = {
  padding: '3px 0',
  color: 'var(--text)',
  wordBreak: 'break-all',
}

export function nodeFrame(opts: {
  colour: string
  selected?: boolean
  dimmed?: boolean
  dashed?: boolean
  width: number
}): CSSProperties {
  return {
    background: 'var(--node-bg)',
    border: `2px ${opts.dashed ? 'dashed' : 'solid'} ${opts.selected ? 'var(--node-selected)' : opts.colour}`,
    borderRadius: 8,
    padding: '10px 14px',
    width: opts.width,
    opacity: opts.dimmed ? 0.35 : 1,
    transition: 'opacity 150ms',
    boxShadow: opts.selected ? '0 0 0 3px rgba(59,130,246,0.2)' : '0 1px 4px rgba(0,0,0,0.1)',
  }
}
