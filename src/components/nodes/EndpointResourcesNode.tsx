import { Handle, Position } from '@xyflow/react'
import type { NodeProps } from '@xyflow/react'
import ApiInfo from '../ApiInfo'
import { useRowDimmed } from '../../context/entitySelectionContext'
import type { EndpointResourcesNodeData } from '../../lib/entityGraph'
import { nodeFrame, short } from './entityNodeStyles'

const API_ENDPOINT = 'provenance: resources[] where endpoints contains {endpoint}'

export default function EndpointResourcesNode({ data, selected }: NodeProps) {
  const { label, summary, state } = data as EndpointResourcesNodeData
  const dimmed = useRowDimmed(summary.endpoint)
  const { resources, firstStartDate, lastStartDate, openResources } = summary

  return (
    <div style={nodeFrame({ colour: '#8b5cf6', selected, dimmed, dashed: state === 'ended', width: 340 })}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 4 }}>
        <strong style={{ fontSize: 13, color: 'var(--text)' }}>{label}</strong>
        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          <span style={{ fontSize: 11, fontWeight: 600, color: 'var(--text-muted)' }}>{resources.length}</span>
          <ApiInfo url={API_ENDPOINT} source="files" />
        </div>
      </div>

      <p style={{ margin: '0 0 8px', fontSize: 10, color: 'var(--text-muted)' }}>
        {firstStartDate
          ? `${firstStartDate}${lastStartDate !== firstStartDate ? ` → ${lastStartDate}` : ''}`
          : 'No dates recorded'}
        {' · '}
        {openResources.length ? `${openResources.length} in use` : 'none in use'}
      </p>

      {resources.length === 0 ? (
        <p style={{ margin: 0, fontSize: 11, color: 'var(--text-muted)' }}>No resources linked to this endpoint.</p>
      ) : (
        <div className="nodrag nowheel" style={{ maxHeight: 220, overflowY: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 10 }}>
            <thead>
              <tr style={{ color: 'var(--text-muted)', textAlign: 'left' }}>
                <th style={{ padding: '2px 6px 4px 0', fontWeight: 500 }}>Resource</th>
                <th style={{ padding: '2px 6px 4px 0', fontWeight: 500 }}>Start</th>
                <th style={{ padding: '2px 6px 4px 0', fontWeight: 500 }}>End</th>
                <th style={{ padding: '2px 0 4px', fontWeight: 500, textAlign: 'right' }}>Facts</th>
              </tr>
            </thead>
            <tbody>
              {resources.map((r) => {
                const inUse = !r.endDate
                return (
                  <tr key={r.resource} style={{ background: inUse ? 'rgba(16,185,129,0.1)' : undefined }}>
                    <td style={{ padding: '2px 6px 2px 0', fontFamily: 'ui-monospace, monospace', color: 'var(--text)' }} title={r.resource}>
                      {short(r.resource)}…
                    </td>
                    <td style={{ padding: '2px 6px 2px 0', color: 'var(--text-muted)', whiteSpace: 'nowrap' }}>
                      {r.startDate ?? '—'}
                    </td>
                    <td style={{ padding: '2px 6px 2px 0', color: inUse ? '#10b981' : 'var(--text-muted)', whiteSpace: 'nowrap' }}>
                      {r.endDate ?? 'in use'}
                    </td>
                    <td style={{ padding: '2px 0', color: 'var(--text-muted)', textAlign: 'right' }}>
                      {r.factCount}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}

      <Handle type="target" position={Position.Left} />
      <Handle type="source" position={Position.Right} />
    </div>
  )
}
