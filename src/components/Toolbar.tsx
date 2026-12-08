import { useSearch } from '../context/searchContext'
import type { SearchMode } from '../context/searchContext'
import { parseEntityInput } from '../lib/provenanceModel'

const LEGEND = [
  { color: '#10b981', label: 'Data Source' },
  { color: '#f59e0b', label: 'Process' },
  { color: '#8b5cf6', label: 'Data Store' },
  { color: '#ef4444', label: 'Output' }
]

const MODE_TABS: { id: SearchMode; label: string }[] = [
  { id: 'endpoint', label: 'Endpoint search' },
  { id: 'entity',   label: 'Entity search' },
]

export default function Toolbar() {
  const { mode, setMode, endpointUrl, setEndpointUrl, entityInput, setEntityInput } = useSearch()
  const isEntity = mode === 'entity'
  const entityInvalid = isEntity && entityInput.trim() !== '' && parseEntityInput(entityInput) == null

  return (
    <header
      style={{
        display: 'flex',
        alignItems: 'center',
        gap: 16,
        padding: '10px 16px',
        background: 'var(--surface)',
        borderBottom: '1px solid var(--border)',
        flexShrink: 0,
      }}
    >
      <strong style={{ fontSize: 15, color: 'var(--text)', whiteSpace: 'nowrap' }}>Planning Data Flow Map</strong>

      <div style={{ display: 'flex', alignItems: 'center', gap: 4, background: 'var(--bg)', border: '1px solid var(--border)', borderRadius: 6, padding: 3, flexShrink: 0 }}>
        {MODE_TABS.map((tab) => {
          const active = tab.id === mode
          return (
            <button
              key={tab.id}
              onClick={() => setMode(tab.id)}
              aria-pressed={active}
              style={{
                padding: '4px 10px',
                fontSize: 12,
                borderRadius: 4,
                border: 'none',
                cursor: active ? 'default' : 'pointer',
                background: active ? 'var(--surface)' : 'transparent',
                color: active ? 'var(--text)' : 'var(--text-muted)',
                fontWeight: active ? 600 : 400,
                boxShadow: active ? '0 1px 3px rgba(0,0,0,0.1)' : 'none',
              }}
            >
              {tab.label}
            </button>
          )
        })}
      </div>

      <input
        type="text"
        placeholder={isEntity ? 'Entity number or planning.data.gov.uk entity URL…' : 'Paste endpoint URL…'}
        value={isEntity ? entityInput : endpointUrl}
        onChange={(e) => (isEntity ? setEntityInput : setEndpointUrl)(e.target.value)}
        aria-invalid={entityInvalid}
        title={entityInvalid ? 'Enter an entity number, e.g. 44000001' : undefined}
        style={{
          flex: 1,
          maxWidth: 520,
          margin: '0 auto',
          padding: '6px 10px',
          fontSize: 12,
          border: `1px solid ${entityInvalid ? '#ef4444' : 'var(--node-border)'}`,
          borderRadius: 5,
          background: 'var(--bg)',
          color: 'var(--text)',
          outline: 'none',
        }}
      />

      <div style={{ display: 'flex', gap: 16, marginLeft: 'auto' }}>
        {LEGEND.map(({ color, label }) => (
          <div key={label} style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <span
              style={{
                width: 12,
                height: 12,
                borderRadius: 3,
                background: color,
                display: 'inline-block',
              }}
            />
            <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>{label}</span>
          </div>
        ))}
      </div>
    </header>
  )
}
