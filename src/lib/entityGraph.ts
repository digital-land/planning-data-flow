// Builds the entity-search graph: one node per source endpoint on the left,
// feeding a current-facts node, feeding the entity on the right.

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

const ENDPOINT_X = 0
const FACTS_X = 520
const ENTITY_X = 1000
const ENDPOINT_STRIDE = 320

export const STATE_COLOUR: Record<EndpointState, string> = {
  active: '#10b981',
  'active-historic': '#f59e0b',
  unknown: '#94a3b8',
  ended: '#94a3b8',
}

export type SourceEndpointNodeData = {
  label: string
  summary: EndpointSummary
  status?: EndpointStatus
  state: EndpointState
}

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

export function buildEntityGraph(
  model: ProvenanceModel,
  statuses: Map<string, EndpointStatus>,
  today?: string,
): { nodes: Node[]; edges: Edge[] } {
  const states = new Map<string, EndpointState>(
    model.endpoints.map((e) => [e.endpoint, endpointState(e, statuses.get(e.endpoint), today)]),
  )
  const ordered = sortEndpoints(model.endpoints, states)

  const columnHeight = Math.max(0, (ordered.length - 1) * ENDPOINT_STRIDE)
  const midY = columnHeight / 2

  const endpointNodes: Node[] = ordered.map((summary, i) => ({
    id: endpointNodeId(summary.endpoint),
    type: 'sourceEndpoint',
    position: { x: ENDPOINT_X, y: i * ENDPOINT_STRIDE },
    data: {
      label: 'Source endpoint',
      summary,
      status: statuses.get(summary.endpoint),
      state: states.get(summary.endpoint) ?? 'unknown',
    } satisfies SourceEndpointNodeData,
  }))

  const factsNode: Node = {
    id: FACTS_NODE_ID,
    type: 'provenanceFacts',
    position: { x: FACTS_X, y: Math.max(0, midY - 120) },
    data: {
      label: 'Current facts',
      facts: model.currentFacts,
      historicFactCount: model.historicFactCount,
      endpointStates: Object.fromEntries(states),
    } satisfies ProvenanceFactsNodeData,
  }

  const entityNode: Node = {
    id: ENTITY_NODE_ID,
    type: 'entity',
    position: { x: ENTITY_X, y: Math.max(0, midY - 120) },
    data: { label: 'Entity', entity: model.entity },
  }

  const edges: Edge[] = ordered.map((summary) => {
    const state = states.get(summary.endpoint) ?? 'unknown'
    const n = summary.currentFactCount
    return {
      id: `e-${summary.endpoint}`,
      source: endpointNodeId(summary.endpoint),
      target: FACTS_NODE_ID,
      animated: state === 'active',
      label: n > 0 ? `${n} current fact${n === 1 ? '' : 's'}` : 'historic only',
      style: {
        stroke: STATE_COLOUR[state],
        strokeWidth: n > 0 ? 2 : 1,
        strokeDasharray: state === 'ended' || n === 0 ? '6 4' : undefined,
      },
      data: { endpoint: summary.endpoint, state } satisfies EntityGraphEdgeData,
    }
  })

  edges.push({
    id: 'e-facts-entity',
    source: FACTS_NODE_ID,
    target: ENTITY_NODE_ID,
    animated: true,
  })

  return { nodes: [...endpointNodes, factsNode, entityNode], edges }
}
