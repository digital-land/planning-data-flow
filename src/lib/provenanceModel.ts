// Pure functions that turn a raw entity provenance document into the shape the
// entity-search graph needs: current facts, and one summary per endpoint that
// has ever supplied data for the entity.
//
// Kept free of browser/Vite APIs so it can be unit tested with `bun test`.

import type {
  EntityProvenance,
  ProvenanceSource,
} from '../services/provenance'

// ---- Types ----------------------------------------------------------------

export type ResourceSummary = {
  resource: string
  startDate?: string
  endDate?: string
  endpoints: string[]
}

export type FactSummary = {
  fact: string
  field: string
  value: string
  priority?: number
  entryDate?: string
  /** Endpoint hashes whose resources assert this fact. */
  endpoints: string[]
  statementCount: number
}

export type EndpointSummary = {
  endpoint: string
  url: string
  organisations: string[]
  sources: ProvenanceSource[]
  /** Resources collected from this endpoint, newest first. */
  resources: ResourceSummary[]
  firstStartDate?: string
  lastStartDate?: string
  /** Resources with no end-date, i.e. still in use. */
  openResources: string[]
  /** Fields of the entity's current facts that this endpoint asserts. */
  currentFields: string[]
  /** Current fields that no other endpoint asserts. */
  soleSourceFields: string[]
  currentFactCount: number
}

export type ProvenanceModel = {
  entity: number
  dataset: string
  currentFacts: FactSummary[]
  historicFactCount: number
  endpoints: EndpointSummary[]
  /** Resources the document doesn't link to any endpoint. */
  unlinkedResources: ResourceSummary[]
}

/** Endpoint status looked up from Datasette (not in the provenance file). */
export type EndpointStatus = {
  endpoint: string
  endDate?: string
  latestStatus?: string
  latestException?: string
  latestLogEntryDate?: string
}

export type EndpointState = 'active' | 'active-historic' | 'ended' | 'unknown'

// ---- Builders -------------------------------------------------------------

const blank = (v: string | null | undefined): string | undefined => (v ? v : undefined)

/** Newest first; undated last. */
function byStartDesc(a: ResourceSummary, b: ResourceSummary): number {
  return (b.startDate ?? '').localeCompare(a.startDate ?? '')
}

export function buildProvenanceModel(doc: EntityProvenance): ProvenanceModel {
  const resources = new Map<string, ResourceSummary>()
  for (const r of doc.resources ?? []) {
    resources.set(r.resource, {
      resource: r.resource,
      startDate: blank(r['start-date']),
      endDate: blank(r['end-date']),
      endpoints: r.endpoints ?? [],
    })
  }

  // fact -> endpoints that assert it, and statement counts
  const factEndpoints = new Map<string, Set<string>>()
  const factStatements = new Map<string, number>()
  for (const s of doc.statements ?? []) {
    factStatements.set(s.fact, (factStatements.get(s.fact) ?? 0) + 1)
    const eps = factEndpoints.get(s.fact) ?? new Set<string>()
    for (const ep of resources.get(s.resource)?.endpoints ?? []) eps.add(ep)
    factEndpoints.set(s.fact, eps)
  }

  const currentFacts: FactSummary[] = (doc.facts ?? [])
    .filter((f) => f.current)
    .map((f) => ({
      fact: f.fact,
      field: f.field,
      value: f.value ?? '',
      priority: f.priority,
      entryDate: f['entry-date'],
      endpoints: [...(factEndpoints.get(f.fact) ?? [])].sort(),
      statementCount: factStatements.get(f.fact) ?? 0,
    }))
    .sort((a, b) => a.field.localeCompare(b.field))

  const historicFactCount = (doc.facts ?? []).length - currentFacts.length

  // endpoint -> resources
  const endpointResources = new Map<string, ResourceSummary[]>()
  const unlinkedResources: ResourceSummary[] = []
  for (const r of resources.values()) {
    if (!r.endpoints.length) unlinkedResources.push(r)
    for (const ep of r.endpoints) {
      const list = endpointResources.get(ep) ?? []
      list.push(r)
      endpointResources.set(ep, list)
    }
  }

  const endpoints: EndpointSummary[] = (doc.endpoints ?? []).map((e) => {
    const res = (endpointResources.get(e.endpoint) ?? []).sort(byStartDesc)
    const starts = res.map((r) => r.startDate).filter((d): d is string => !!d).sort()

    const supplied = currentFacts.filter((f) => f.endpoints.includes(e.endpoint))
    const currentFields = [...new Set(supplied.map((f) => f.field))].sort()
    const soleSourceFields = [
      ...new Set(
        supplied.filter((f) => f.endpoints.length === 1).map((f) => f.field),
      ),
    ].sort()

    return {
      endpoint: e.endpoint,
      url: e['endpoint-url'],
      organisations: [
        ...new Set((e.sources ?? []).map((s) => s.organisation).filter((o): o is string => !!o)),
      ],
      sources: e.sources ?? [],
      resources: res,
      firstStartDate: starts[0],
      lastStartDate: starts[starts.length - 1],
      openResources: res.filter((r) => !r.endDate).map((r) => r.resource),
      currentFields,
      soleSourceFields,
      currentFactCount: supplied.length,
    }
  })

  endpoints.sort(
    (a, b) =>
      b.currentFactCount - a.currentFactCount ||
      (b.lastStartDate ?? '').localeCompare(a.lastStartDate ?? ''),
  )

  return {
    entity: Number(doc.entity),
    dataset: doc.dataset,
    currentFacts,
    historicFactCount,
    endpoints,
    unlinkedResources: unlinkedResources.sort(byStartDesc),
  }
}

/**
 * Classify an endpoint using its Datasette status.
 * - ended:           endpoint has an end-date on or before today
 * - active:          not ended and asserts at least one current fact
 * - active-historic: not ended but only asserted superseded facts
 * - unknown:         no status row found
 */
export function endpointState(
  summary: EndpointSummary,
  status: EndpointStatus | undefined,
  today: string = new Date().toISOString().slice(0, 10),
): EndpointState {
  if (!status) return 'unknown'
  if (status.endDate && status.endDate <= today) return 'ended'
  return summary.currentFactCount > 0 ? 'active' : 'active-historic'
}

/** Ended endpoints that are still the only source for a current fact. */
export function isOrphanedSource(summary: EndpointSummary, state: EndpointState): boolean {
  return state === 'ended' && summary.soleSourceFields.length > 0
}

const STATE_RANK: Record<EndpointState, number> = {
  active: 0,
  'active-historic': 1,
  unknown: 2,
  ended: 3,
}

/** Active endpoints first, then by facts supplied, then most recent. */
export function sortEndpoints(
  endpoints: EndpointSummary[],
  states: Map<string, EndpointState>,
): EndpointSummary[] {
  return [...endpoints].sort(
    (a, b) =>
      STATE_RANK[states.get(a.endpoint) ?? 'unknown'] - STATE_RANK[states.get(b.endpoint) ?? 'unknown'] ||
      b.currentFactCount - a.currentFactCount ||
      (b.lastStartDate ?? '').localeCompare(a.lastStartDate ?? ''),
  )
}

/** Accepts "44000001" or a planning.data.gov.uk entity URL. */
export function parseEntityInput(input: string): number | null {
  const trimmed = input.trim()
  if (!trimmed) return null
  const match = /^(\d+)$/.exec(trimmed) ?? /\/entity\/(\d+)(?:[./?#]|$)/.exec(trimmed)
  if (!match) return null
  const n = Number(match[1])
  return Number.isSafeInteger(n) && n > 0 ? n : null
}
