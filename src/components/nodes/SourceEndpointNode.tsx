import { useState } from 'react'
import { Handle, Position } from '@xyflow/react'
import type { NodeProps } from '@xyflow/react'
import ApiInfo from '../ApiInfo'
import { useSearch } from '../../context/searchContext'
import { useEntitySelection } from '../../context/entitySelectionContext'
import { STATE_COLOUR } from '../../lib/entityGraph'
import type { SourceEndpointNodeData } from '../../lib/entityGraph'
import { isOrphanedSource } from '../../lib/provenanceModel'
import type { EndpointState, EndpointStatus } from '../../lib/provenanceModel'

const API_ENDPOINT = 'provenance: endpoints[], resources[]\nstatus: digital-land.endpoint + performance.endpoint_dataset_summary'

const short = (hash: string) => hash.slice(0, 10)

function statusLabel(state: EndpointState, status?: EndpointStatus): string {
  switch (state) {
    case 'active':
      return status?.latestStatus ? `Active · ${status.latestStatus}` : 'Active'
    case 'active-historic':
      return 'Active · historic only'
    case 'ended':
      return status?.endDate ? `Ended ${status.endDate}` : 'Ended'
    default:
      return 'Status unknown'
  }
}

const labelCell = {
  padding: '3px 6px 3px 0',
  color: 'var(--text-muted)',
  whiteSpace: 'nowrap' as const,
  verticalAlign: 'top' as const,
  fontWeight: 500,
}
const valueCell = { padding: '3px 0', color: 'var(--text)', wordBreak: 'break-all' as const }

export default function SourceEndpointNode({ data, selected }: NodeProps) {
  const { summary, status, state } = data as SourceEndpointNodeData
  const { traceEndpoint } = useSearch()
  const { selectedFact, highlightedEndpoints } = useEntitySelection()
  const [showResources, setShowResources] = useState(false)

  const colour = STATE_COLOUR[state]
  const dimmed = selectedFact != null && !highlightedEndpoints.has(summary.endpoint)
  const orphaned = isOrphanedSource(summary, state)
  const sole = new Set(summary.soleSourceFields)
  const latest = summary.resources[0]

  return (
    <div
      style={{
        background: 'var(--node-bg)',
        border: `2px ${state === 'ended' ? 'dashed' : 'solid'} ${selected ? 'var(--node-selected)' : colour}`,
        borderRadius: 8,
        padding: '10px 14px',
        width: 380,
        opacity: dimmed ? 0.35 : 1,
        transition: 'opacity 150ms',
        boxShadow: selected ? '0 0 0 3px rgba(59,130,246,0.2)' : '0 1px 4px rgba(0,0,0,0.1)',
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, marginBottom: 8 }}>
        <strong style={{ fontSize: 13, color: 'var(--text)' }}>
          {summary.organisations.join(', ') || 'Unknown organisation'}
        </strong>
        <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexShrink: 0 }}>
          <span
            style={{
              fontSize: 11,
              fontWeight: 600,
              color: colour,
              background: `${colour}1a`,
              padding: '2px 6px',
              borderRadius: 4,
              whiteSpace: 'nowrap',
            }}
          >
            {statusLabel(state, status)}
          </span>
          <ApiInfo url={API_ENDPOINT} source="files" />
        </div>
      </div>

      {orphaned && (
        <p
          style={{
            margin: '0 0 8px',
            fontSize: 11,
            color: '#b45309',
            background: 'rgba(245,158,11,0.12)',
            border: '1px solid #f59e0b',
            borderRadius: 5,
            padding: '4px 6px',
          }}
        >
          ⚠ Endpoint has ended but is still the only source for: {summary.soleSourceFields.join(', ')}
        </p>
      )}

      <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 11 }}>
        <tbody>
          <tr>
            <td style={labelCell}>Endpoint URL</td>
            <td style={valueCell}>
              <a href={summary.url} target="_blank" rel="noreferrer" className="nodrag" style={{ color: 'var(--accent)' }}>
                {summary.url}
              </a>
            </td>
          </tr>
          <tr>
            <td style={labelCell}>Endpoint hash</td>
            <td style={{ ...valueCell, fontFamily: 'ui-monospace, monospace' }} title={summary.endpoint}>
              {short(summary.endpoint)}…
            </td>
          </tr>
          {status?.latestLogEntryDate && (
            <tr>
              <td style={labelCell}>Last collected</td>
              <td style={valueCell}>{status.latestLogEntryDate}</td>
            </tr>
          )}
          {status?.latestException && (
            <tr>
              <td style={labelCell}>Latest exception</td>
              <td style={{ ...valueCell, color: '#ef4444' }}>{status.latestException}</td>
            </tr>
          )}
          <tr>
            <td style={labelCell}>Resources</td>
            <td style={valueCell}>
              {summary.resources.length}
              {summary.firstStartDate && (
                <span style={{ color: 'var(--text-muted)' }}>
                  {' '}· {summary.firstStartDate}
                  {summary.lastStartDate !== summary.firstStartDate && ` → ${summary.lastStartDate}`}
                </span>
              )}
            </td>
          </tr>
          {latest && (
            <tr>
              <td style={labelCell}>Latest resource</td>
              <td style={{ ...valueCell, fontFamily: 'ui-monospace, monospace' }} title={latest.resource}>
                {short(latest.resource)}…{' '}
                <span style={{ fontFamily: 'inherit', color: latest.endDate ? 'var(--text-muted)' : '#10b981' }}>
                  {latest.endDate ? `ended ${latest.endDate}` : 'in use'}
                </span>
              </td>
            </tr>
          )}
        </tbody>
      </table>

      <div style={{ marginTop: 8 }}>
        <div style={{ fontSize: 11, color: 'var(--text-muted)', fontWeight: 500, marginBottom: 4 }}>
          Supplies {summary.currentFactCount} current fact{summary.currentFactCount === 1 ? '' : 's'}
        </div>
        {summary.currentFields.length > 0 ? (
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>
            {summary.currentFields.map((field) => (
              <span
                key={field}
                title={sole.has(field) ? 'Only this endpoint supplies this field' : 'Also supplied by another endpoint'}
                style={{
                  fontSize: 10,
                  padding: '1px 6px',
                  borderRadius: 10,
                  border: `1px solid ${sole.has(field) ? colour : 'var(--node-border)'}`,
                  color: 'var(--text)',
                  fontWeight: sole.has(field) ? 600 : 400,
                }}
              >
                {field}
              </span>
            ))}
          </div>
        ) : (
          <p style={{ margin: 0, fontSize: 11, color: 'var(--text-muted)' }}>
            None. Its facts have all been superseded.
          </p>
        )}
      </div>

      {summary.resources.length > 0 && (
        <div style={{ marginTop: 8 }}>
          <button
            className="nodrag"
            onClick={() => setShowResources((v) => !v)}
            style={{
              background: 'none',
              border: 'none',
              padding: 0,
              fontSize: 11,
              color: 'var(--accent)',
              cursor: 'pointer',
            }}
          >
            {showResources ? '▾ Hide' : '▸ Show'} {summary.resources.length} resource{summary.resources.length === 1 ? '' : 's'}
          </button>
          {showResources && (
            <div className="nodrag nowheel" style={{ maxHeight: 180, overflowY: 'auto', marginTop: 4 }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 10 }}>
                <tbody>
                  {summary.resources.map((r) => (
                    <tr key={r.resource}>
                      <td style={{ padding: '2px 6px 2px 0', fontFamily: 'ui-monospace, monospace' }} title={r.resource}>
                        {short(r.resource)}…
                      </td>
                      <td style={{ padding: '2px 6px 2px 0', color: 'var(--text-muted)', whiteSpace: 'nowrap' }}>
                        {r.startDate ?? '—'}
                      </td>
                      <td style={{ padding: '2px 0', color: r.endDate ? 'var(--text-muted)' : '#10b981', whiteSpace: 'nowrap' }}>
                        {r.endDate ? `→ ${r.endDate}` : 'in use'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {state === 'ended' ? (
        // Endpoint search resolves URLs via performance.endpoint_dataset_resource_summary,
        // which only holds active endpoints.
        <p style={{ margin: '10px 0 0', fontSize: 10, color: 'var(--text-muted)' }}>
          Ended endpoints can't be traced forward in endpoint search.
        </p>
      ) : (
        <button
          className="nodrag"
          onClick={() => traceEndpoint(summary.url)}
          title="Open this endpoint in endpoint search"
          style={{
            marginTop: 10,
            width: '100%',
            padding: '5px 8px',
            fontSize: 11,
            fontWeight: 600,
            borderRadius: 5,
            border: '1px solid var(--node-border)',
            background: 'var(--bg)',
            color: 'var(--text)',
            cursor: 'pointer',
          }}
        >
          Trace forward in endpoint search →
        </button>
      )}

      <Handle type="source" position={Position.Right} />
    </div>
  )
}
