// Builds the entity-search graph. Each endpoint gets its own row, mirroring
// endpoint search, and every row feeds the entity's current facts:
//
//   Source endpoint → Resources → Facts from endpoint ─┐
//   Source endpoint → Resources → Facts from endpoint ─┼─► Current facts ─► Entity
//   Source endpoint → Resources → Facts from endpoint ─┘

import type { Edge, Node } from '@xyflow/react'
import {
  endpointState,
  sortEndpoints,
} from './provenanceModel'
import type {
  EndpointState,
  EndpointStatus,
  EndpointSummary,
  FactSummary,
  ProvenanceModel,
} from './provenanceModel'

export const FACTS_NODE_ID = 'provenance-facts'
export const ENTITY_NODE_ID = 'entity'

const COL = {
  endpoint: 0,
  resources: 440,
  endpointFacts: 840,
  facts: 1300,
  entity: 1760,
}
const ROW_STRIDE = 360

export const STATE_COLOUR: Record<EndpointState, string> = {
  active: '#10b981',
  'active-historic': '#f59e0b',
  unknown: '#94a3b8',
  ended: '#94a3b8',
}

/** Shared by every node in an endpoint's row. */
export type EndpointRowData = {
  label: string
  summary: EndpointSummary
  state: EndpointState
}

export type SourceEndpointNodeData = EndpointRowData & {
  status?: EndpointStatus
}

export type EndpointResourcesNodeData = EndpointRowData
export type EndpointFactsNodeData = EndpointRowData

export type ProvenanceFactsNodeData = {
  label: string
  facts: FactSummary[]
  historicFactCount: number
  endpointStates: Record<string, EndpointState>
}

export type EntityGraphEdgeData = {
  endpoint: string
  state: EndpointState
}

export function endpointNodeId(hash: string): string {
  return `endpoint-${hash}`
}
export function resourcesNodeId(hash: string): string {
  return `resources-${hash}`
}
export function endpointFactsNodeId(hash: string): string {
  return `endpoint-facts-${hash}`
}

export function buildEntityGraph(
  model: ProvenanceModel,
  statuses: Map<string, EndpointStatus>,
  today?: string,
): { nodes: Node[]; edges: Edge[] } {
  const states = new Map<string, EndpointState>(
    model.endpoints.map((e) => [e.endpoint, endpointState(e, statuses.get(e.endpoint), today)]),
  )
  const ordered = sortEndpoints(model.endpoints, states)

  const midY = Math.max(0, ((ordered.length - 1) * ROW_STRIDE) / 2)

  const nodes: Node[] = []
  const edges: Edge[] = []

  ordered.forEach((summary, i) => {
    const hash = summary.endpoint
    const state = states.get(hash) ?? 'unknown'
    const y = i * ROW_STRIDE
    const row: EndpointRowData = { label: '', summary, state }

    nodes.push(
      {
        id: endpointNodeId(hash),
        type: 'sourceEndpoint',
        position: { x: COL.endpoint, y },
        data: { ...row, label: 'Source endpoint', status: statuses.get(hash) } satisfies SourceEndpointNodeData,
      },
      {
        id: resourcesNodeId(hash),
        type: 'endpointResources',
        position: { x: COL.resources, y },
        data: { ...row, label: 'Resources' } satisfies EndpointResourcesNodeData,
      },
      {
        id: endpointFactsNodeId(hash),
        type: 'endpointFacts',
        position: { x: COL.endpointFacts, y },
        data: { ...row, label: 'Facts from endpoint' } satisfies EndpointFactsNodeData,
      },
    )

    const n = summary.currentFactCount
    const dashed = state === 'ended' || n === 0
    const style = {
      stroke: STATE_COLOUR[state],
      strokeWidth: n > 0 ? 2 : 1,
      strokeDasharray: dashed ? '6 4' : undefined,
    }
    const data: EntityGraphEdgeData = { endpoint: hash, state }
    const animated = state === 'active'

    edges.push(
      { id: `e-endpoint-resources-${hash}`, source: endpointNodeId(hash), target: resourcesNodeId(hash), animated, style, data },
      { id: `e-resources-facts-${hash}`, source: resourcesNodeId(hash), target: endpointFactsNodeId(hash), animated, style, data },
      {
        id: `e-endpoint-facts-current-${hash}`,
        source: endpointFactsNodeId(hash),
        target: FACTS_NODE_ID,
        animated,
        label: n > 0 ? `${n} current fact${n === 1 ? '' : 's'}` : 'historic only',
        style,
        data,
      },
    )
  })

  nodes.push(
    {
      id: FACTS_NODE_ID,
      type: 'provenanceFacts',
      position: { x: COL.facts, y: Math.max(0, midY - 120) },
      data: {
        label: 'Current facts',
        facts: model.currentFacts,
        historicFactCount: model.historicFactCount,
        endpointStates: Object.fromEntries(states),
      } satisfies ProvenanceFactsNodeData,
    },
    {
      id: ENTITY_NODE_ID,
      type: 'entity',
      position: { x: COL.entity, y: Math.max(0, midY - 120) },
      data: { label: 'Entity', entity: model.entity },
    },
  )

  edges.push({ id: 'e-facts-entity', source: FACTS_NODE_ID, target: ENTITY_NODE_ID, animated: true })

  return { nodes, edges }
}
