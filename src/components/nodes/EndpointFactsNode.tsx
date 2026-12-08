import { Handle, Position } from '@xyflow/react'
import type { NodeProps } from '@xyflow/react'
import ApiInfo from '../ApiInfo'
import { useEntitySelection, useRowDimmed } from '../../context/entitySelectionContext'
import type { EndpointFactsNodeData } from '../../lib/entityGraph'
import { nodeFrame } from './entityNodeStyles'

const API_ENDPOINT = 'provenance: statements[] from this endpoint\'s resources → facts[]'

const MAX_VALUE = 60

export default function EndpointFactsNode({ data, selected }: NodeProps) {
  const { label, summary, state } = data as EndpointFactsNodeData
  const dimmed = useRowDimmed(summary.endpoint)
  const { selectedFact, setSelectedFact } = useEntitySelection()
  // current fields no other endpoint supplies
  const sole = new Set(summary.soleSourceFields)
  const superseded = summary.facts.length - summary.currentFactCount

  return (
    <div style={nodeFrame({ colour: '#ef4444', selected, dimmed, dashed: state === 'ended', width: 380 })}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 4 }}>
        <strong style={{ fontSize: 13, color: 'var(--text)' }}>{label}</strong>
        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          <span style={{ fontSize: 11, fontWeight: 600, color: 'var(--text-muted)' }}>
            {summary.currentFactCount} current{superseded > 0 ? ` · ${superseded} superseded` : ''}
          </span>
          <ApiInfo url={API_ENDPOINT} source="files" />
        </div>
      </div>
      <p style={{ margin: '0 0 8px', fontSize: 10, color: 'var(--text-muted)' }}>
        Every fact this endpoint has asserted for the entity, current first.
      </p>

      {summary.facts.length === 0 ? (
        <p style={{ margin: 0, fontSize: 11, color: 'var(--text-muted)' }}>No facts asserted.</p>
      ) : (
        <div className="nodrag nowheel" style={{ display: 'flex', flexDirection: 'column', gap: 3, maxHeight: 240, overflowY: 'auto' }}>
          {summary.facts.map((f) => {
            const isSelected = f.fact === selectedFact
            const value = f.value.length > MAX_VALUE ? `${f.value.slice(0, MAX_VALUE)}…` : f.value
            return (
              <button
                key={f.fact}
                disabled={!f.current}
                onClick={() => setSelectedFact(isSelected ? null : f.fact)}
                title={f.current ? `${f.fact}\nClick to highlight every endpoint supplying this fact` : `${f.fact}\nSuperseded`}
                style={{
                  textAlign: 'left',
                  background: isSelected ? 'rgba(59,130,246,0.12)' : 'var(--bg)',
                  border: `1px solid ${isSelected ? 'var(--node-selected)' : 'var(--node-border)'}`,
                  borderRadius: 5,
                  padding: '4px 7px',
                  fontSize: 11,
                  color: 'var(--text)',
                  cursor: f.current ? 'pointer' : 'default',
                  opacity: f.current ? 1 : 0.55,
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                  <span style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                    <span style={{ fontWeight: 600 }}>{f.field}</span>
                    {f.current && sole.has(f.field) && (
                      <span
                        title="No other endpoint supplies this fact"
                        style={{ fontSize: 9, fontWeight: 600, color: '#b45309', background: 'rgba(245,158,11,0.15)', padding: '0 4px', borderRadius: 3 }}
                      >
                        only source
                      </span>
                    )}
                  </span>
                  <span style={{ fontSize: 10, color: 'var(--text-muted)', whiteSpace: 'nowrap' }}>
                    {f.current ? '' : 'superseded · '}
                    {f.resourceCount} res{f.lastEntryDate ? ` · ${f.lastEntryDate}` : ''}
                  </span>
                </div>
                <div style={{ color: 'var(--text-muted)', wordBreak: 'break-all', marginTop: 1, textDecoration: f.current ? 'none' : 'line-through' }}>
                  {value || <em>empty</em>}
                </div>
              </button>
            )
          })}
        </div>
      )}

      <Handle type="target" position={Position.Left} />
      <Handle type="source" position={Position.Right} />
    </div>
  )
}
