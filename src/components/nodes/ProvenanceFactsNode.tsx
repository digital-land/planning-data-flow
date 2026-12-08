import { Handle, Position } from '@xyflow/react'
import type { NodeProps } from '@xyflow/react'
import ApiInfo from '../ApiInfo'
import { useEntitySelection } from '../../context/entitySelectionContext'
import { STATE_COLOUR } from '../../lib/entityGraph'
import type { ProvenanceFactsNodeData } from '../../lib/entityGraph'

const API_ENDPOINT = '/entity-provenance/{entity}.json → facts[] where current, statements[]'

const MAX_VALUE = 80

export default function ProvenanceFactsNode({ data, selected }: NodeProps) {
  const { label, facts, historicFactCount, endpointStates } = data as ProvenanceFactsNodeData
  const { selectedFact, setSelectedFact } = useEntitySelection()

  return (
    <div
      style={{
        background: 'var(--node-bg)',
        border: `2px solid ${selected ? 'var(--node-selected)' : '#8b5cf6'}`,
        borderRadius: 8,
        padding: '10px 14px',
        width: 380,
        boxShadow: selected ? '0 0 0 3px rgba(59,130,246,0.2)' : '0 1px 4px rgba(0,0,0,0.1)',
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 4 }}>
        <strong style={{ fontSize: 13, color: 'var(--text)' }}>{label}</strong>
        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          <span style={{ fontSize: 11, fontWeight: 600, color: 'var(--text-muted)' }}>{facts.length}</span>
          <ApiInfo url={API_ENDPOINT} source="files" />
        </div>
      </div>
      <p style={{ margin: '0 0 8px', fontSize: 10, color: 'var(--text-muted)' }}>
        Click a fact to highlight the endpoints that supply it.
        {historicFactCount > 0 && ` ${historicFactCount} superseded fact${historicFactCount === 1 ? '' : 's'} not shown.`}
      </p>

      {facts.length === 0 && (
        <p style={{ margin: 0, fontSize: 11, color: 'var(--text-muted)' }}>No current facts.</p>
      )}

      <div className="nodrag nowheel" style={{ display: 'flex', flexDirection: 'column', gap: 4, maxHeight: 420, overflowY: 'auto' }}>
        {facts.map((f) => {
          const isSelected = f.fact === selectedFact
          const value = f.value.length > MAX_VALUE ? `${f.value.slice(0, MAX_VALUE)}…` : f.value
          return (
            <button
              key={f.fact}
              onClick={() => setSelectedFact(isSelected ? null : f.fact)}
              title={f.fact}
              style={{
                textAlign: 'left',
                background: isSelected ? 'rgba(59,130,246,0.12)' : 'var(--bg)',
                border: `1px solid ${isSelected ? 'var(--node-selected)' : 'var(--node-border)'}`,
                borderRadius: 5,
                padding: '5px 8px',
                fontSize: 11,
                color: 'var(--text)',
                cursor: 'pointer',
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                <span style={{ fontWeight: 600 }}>{f.field}</span>
                <span style={{ display: 'flex', gap: 2 }} aria-label={`${f.endpoints.length} endpoint(s)`}>
                  {f.endpoints.map((ep) => {
                    const state = endpointStates[ep] ?? 'unknown'
                    const filled = state === 'active' || state === 'active-historic'
                    return (
                      <span
                        key={ep}
                        title={`${ep.slice(0, 10)}… (${state})`}
                        style={{
                          width: 8,
                          height: 8,
                          borderRadius: '50%',
                          border: `1.5px solid ${STATE_COLOUR[state]}`,
                          background: filled ? STATE_COLOUR[state] : 'transparent',
                          display: 'inline-block',
                        }}
                      />
                    )
                  })}
                </span>
              </div>
              <div style={{ color: 'var(--text-muted)', wordBreak: 'break-all', marginTop: 2 }}>
                {value || <em>empty</em>}
              </div>
            </button>
          )
        })}
      </div>

      <Handle type="target" position={Position.Left} />
      <Handle type="source" position={Position.Right} />
    </div>
  )
}
