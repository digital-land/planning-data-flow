import { Handle, Position } from '@xyflow/react'
import type { NodeProps } from '@xyflow/react'
import ApiInfo from '../ApiInfo'
import { useSearch } from '../../context/searchContext'
import { useRowDimmed } from '../../context/entitySelectionContext'
import { STATE_COLOUR } from '../../lib/entityGraph'
import type { SourceEndpointNodeData } from '../../lib/entityGraph'
import { isOrphanedSource } from '../../lib/provenanceModel'
import type { EndpointState, EndpointStatus } from '../../lib/provenanceModel'
import { labelCell, nodeFrame, short, valueCell } from './entityNodeStyles'

const API_ENDPOINT = 'provenance: endpoints[]\nstatus: digital-land.endpoint + performance.endpoint_dataset_summary'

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

export default function SourceEndpointNode({ data, selected }: NodeProps) {
  const { summary, status, state } = data as SourceEndpointNodeData
  const { traceEndpoint } = useSearch()
  const dimmed = useRowDimmed(summary.endpoint)

  const colour = STATE_COLOUR[state]
  const orphaned = isOrphanedSource(summary, state)

  return (
    <div style={nodeFrame({ colour, selected, dimmed, dashed: state === 'ended', width: 360 })}>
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
          {summary.sources[0]?.licence && (
            <tr>
              <td style={labelCell}>Licence</td>
              <td style={valueCell}>{summary.sources.map((s) => s.licence).filter(Boolean).join(', ')}</td>
            </tr>
          )}
        </tbody>
      </table>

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
