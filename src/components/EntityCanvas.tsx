import { useEffect, useMemo, useState } from 'react'
import type { ReactNode } from 'react'
import {
  ReactFlow,
  Controls,
  MiniMap,
  Background,
  BackgroundVariant,
  Panel,
  useNodesState,
} from '@xyflow/react'
import type { Edge } from '@xyflow/react'
import '@xyflow/react/dist/style.css'

import { useSearch } from '../context/searchContext'
import { EntitySelectionContext } from '../context/entitySelectionContext'
import { fetchEntityProvenance, ProvenanceNotFoundError } from '../services/provenance'
import { getEndpointStatuses } from '../services/datasette'
import { buildProvenanceModel, parseEntityInput } from '../lib/provenanceModel'
import type { EndpointStatus, ProvenanceModel } from '../lib/provenanceModel'
import { buildEntityGraph } from '../lib/entityGraph'
import type { EntityGraphEdgeData } from '../lib/entityGraph'
import EntityNode from './nodes/EntityNode'
import SourceEndpointNode from './nodes/SourceEndpointNode'
import ProvenanceFactsNode from './nodes/ProvenanceFactsNode'
import EndpointResourcesNode from './nodes/EndpointResourcesNode'
import EndpointFactsNode from './nodes/EndpointFactsNode'

const nodeTypes = {
  sourceEndpoint: SourceEndpointNode,
  endpointResources: EndpointResourcesNode,
  endpointFacts: EndpointFactsNode,
  provenanceFacts: ProvenanceFactsNode,
  entity: EntityNode,
}

const DEBOUNCE_MS = 500
const NO_STATUSES = new Map<string, EndpointStatus>()

type LoadResult = {
  entity: number
  model?: ProvenanceModel
  statuses?: Map<string, EndpointStatus>
  statusError?: string
  error?: string
}

async function load(entity: number, signal: AbortSignal): Promise<LoadResult> {
  try {
    const doc = await fetchEntityProvenance(entity, signal)
    const model = buildProvenanceModel(doc)
    // Status is a nice-to-have: still draw the graph if Datasette fails.
    try {
      const statuses = await getEndpointStatuses(
        model.endpoints.map((e) => e.endpoint),
        model.dataset,
      )
      return { entity, model, statuses }
    } catch (e) {
      return {
        entity,
        model,
        statuses: new Map(),
        statusError: e instanceof Error ? e.message : 'Status lookup failed',
      }
    }
  } catch (e) {
    if (e instanceof ProvenanceNotFoundError) return { entity, error: e.message }
    if (e instanceof TypeError) {
      // fetch() rejects with TypeError on network/CORS failure.
      return {
        entity,
        error:
          'Could not reach files.planning.data.gov.uk. The files CDN does not send CORS headers yet, ' +
          'so this only works through the local dev proxy until that is enabled.',
      }
    }
    throw e
  }
}

function Message({ children, tone = 'muted' }: { children: ReactNode; tone?: 'muted' | 'error' }) {
  return (
    <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 24 }}>
      <p
        style={{
          margin: 0,
          maxWidth: 520,
          textAlign: 'center',
          fontSize: 13,
          color: tone === 'error' ? '#ef4444' : 'var(--text-muted)',
        }}
      >
        {children}
      </p>
    </div>
  )
}

export default function EntityCanvas() {
  const { entityInput } = useSearch()
  const entity = parseEntityInput(entityInput)
  const [result, setResult] = useState<LoadResult | null>(null)

  useEffect(() => {
    if (entity == null) return
    const controller = new AbortController()
    const timer = setTimeout(() => {
      load(entity, controller.signal)
        .then(setResult)
        .catch((e: unknown) => {
          if (e instanceof Error && e.name === 'AbortError') return
          setResult({ entity, error: e instanceof Error ? e.message : 'Request failed' })
        })
    }, DEBOUNCE_MS)
    return () => {
      clearTimeout(timer)
      controller.abort()
    }
  }, [entity])

  if (entity == null) {
    return (
      <Message>
        {entityInput.trim()
          ? 'Enter an entity number (e.g. 44000001) or a planning.data.gov.uk entity URL.'
          : 'Enter an entity number to trace it back to the endpoint URLs that supply its data.'}
      </Message>
    )
  }

  const current = result?.entity === entity ? result : null
  if (!current) return <Message>Loading provenance for entity {entity}…</Message>
  if (current.error || !current.model) return <Message tone="error">{current.error}</Message>

  return (
    <EntityGraph
      key={entity}
      model={current.model}
      statuses={current.statuses ?? NO_STATUSES}
      statusError={current.statusError}
    />
  )
}

function EntityGraph({
  model,
  statuses,
  statusError,
}: {
  model: ProvenanceModel
  statuses: Map<string, EndpointStatus>
  statusError?: string
}) {
  const graph = useMemo(() => buildEntityGraph(model, statuses), [model, statuses])
  const [nodes, , onNodesChange] = useNodesState(graph.nodes)
  const [selectedFact, setSelectedFact] = useState<string | null>(null)

  const highlightedEndpoints = useMemo(
    () => new Set(model.currentFacts.find((f) => f.fact === selectedFact)?.endpoints ?? []),
    [model, selectedFact],
  )

  const edges: Edge[] = useMemo(() => {
    if (selectedFact == null) return graph.edges
    return graph.edges.map((edge) => {
      const endpoint = (edge.data as EntityGraphEdgeData | undefined)?.endpoint
      if (!endpoint || highlightedEndpoints.has(endpoint)) return edge
      return { ...edge, animated: false, label: undefined, style: { ...edge.style, opacity: 0.15 } }
    })
  }, [graph.edges, selectedFact, highlightedEndpoints])

  const selection = useMemo(
    () => ({ selectedFact, setSelectedFact, highlightedEndpoints }),
    [selectedFact, highlightedEndpoints],
  )

  const activeCount = model.endpoints.filter((e) => {
    const s = statuses.get(e.endpoint)
    return s && !s.endDate
  }).length

  return (
    <EntitySelectionContext.Provider value={selection}>
      <div style={{ flex: 1 }}>
        <ReactFlow
          nodes={nodes}
          edges={edges}
          onNodesChange={onNodesChange}
          nodeTypes={nodeTypes}
          fitView
          fitViewOptions={{ padding: 0.2 }}
          minZoom={0.1}
        >
          <Panel position="top-left">
            <div
              style={{
                background: 'var(--panel-bg)',
                border: '1px solid var(--border)',
                borderRadius: 6,
                padding: '6px 10px',
                fontSize: 12,
                color: 'var(--text)',
              }}
            >
              <strong>{model.dataset}</strong> · entity {model.entity} · {model.endpoints.length} endpoint
              {model.endpoints.length === 1 ? '' : 's'} ({activeCount} active)
              {model.unlinkedResources.length > 0 &&
                ` · ${model.unlinkedResources.length} resource(s) with no known endpoint`}
              {statusError && (
                <div style={{ color: '#ef4444', marginTop: 2 }}>
                  Endpoint status unavailable: {statusError}
                </div>
              )}
            </div>
          </Panel>
          <Controls />
          <MiniMap />
          <Background variant={BackgroundVariant.Dots} gap={20} size={1} />
        </ReactFlow>
      </div>
    </EntitySelectionContext.Provider>
  )
}
