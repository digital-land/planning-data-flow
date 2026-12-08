import { describe, expect, test } from 'bun:test'
import {
  buildProvenanceModel,
  endpointState,
  isOrphanedSource,
  parseEntityInput,
  sortEndpoints,
} from '../src/lib/provenanceModel'
import type { EndpointState, EndpointStatus } from '../src/lib/provenanceModel'
import {
  buildEntityGraph,
  endpointFactsNodeId,
  endpointNodeId,
  FACTS_NODE_ID,
  resourcesNodeId,
} from '../src/lib/entityGraph'
import type { EntityProvenance } from '../src/services/provenance'

// Real provenance documents from files.planning.data.gov.uk/entity-provenance/
import tpz from './fixtures/19100001.json'   // tree-preservation-zone: 1 endpoint, 1 resource
import ca from './fixtures/44000001.json'    // conservation-area: 4 endpoints, 2 organisations
import aonb from './fixtures/1000001.json'   // AONB: one resource collected from 2 endpoints

const doc = (d: unknown) => d as EntityProvenance
const TODAY = '2026-12-08'

const CA = {
  stAlbans: '0f702ed6bb596fcede4c59614aa1b3bb238165df6906ee403aa7146610f6c3ec',
  heCurrent: '64af8ec220eff244a57b2e9a9f08af968bed8575dd4c7fe9882e4108f3bc2b02',
  heOldArcgis: '6cc963eed60a955c0012a61481010d5cc0fbfb595e5d0670c09756540f22cf4d',
  heDownload: 'e80d93bfad63dea0f692c2889a26c285458f6456014811be525693f59f76d266',
}

// Matches Datasette as of 2026-12-08
const CA_STATUSES = new Map<string, EndpointStatus>([
  [CA.stAlbans, { endpoint: CA.stAlbans, latestStatus: '200' }],
  [CA.heCurrent, { endpoint: CA.heCurrent, latestStatus: '200' }],
  [CA.heOldArcgis, { endpoint: CA.heOldArcgis, endDate: '2025-09-05' }],
  [CA.heDownload, { endpoint: CA.heDownload, endDate: '2025-09-01' }],
])

describe('buildProvenanceModel', () => {
  test('single endpoint, single resource', () => {
    const m = buildProvenanceModel(doc(tpz))
    expect(m.dataset).toBe('tree-preservation-zone')
    expect(m.endpoints).toHaveLength(1)
    const [ep] = m.endpoints
    expect(ep.resources).toHaveLength(1)
    expect(ep.organisations).toEqual(['local-authority:BUC'])
    // every current fact comes from the only endpoint, so all are sole-sourced
    expect(ep.currentFactCount).toBe(m.currentFacts.length)
    expect(ep.soleSourceFields).toEqual(ep.currentFields)
  })

  test('multiple endpoints and organisations', () => {
    const m = buildProvenanceModel(doc(ca))
    expect(m.entity).toBe(44000001)
    expect(m.endpoints.map((e) => e.endpoint).sort()).toEqual(Object.values(CA).sort())

    const byHash = Object.fromEntries(m.endpoints.map((e) => [e.endpoint, e]))
    // geometry and reference only come from St Albans
    expect(byHash[CA.stAlbans].soleSourceFields).toEqual(
      expect.arrayContaining(['geometry', 'reference']),
    )
    // name is asserted by several endpoints, so it's nobody's sole source
    for (const e of m.endpoints) expect(e.soleSourceFields).not.toContain('name')
    const name = m.currentFacts.find((f) => f.field === 'name')!
    expect(name.endpoints.length).toBeGreaterThan(1)

    expect(byHash[CA.heCurrent].openResources).toHaveLength(1)
    expect(byHash[CA.heOldArcgis].openResources).toHaveLength(0)
  })

  test('only current facts are listed', () => {
    const m = buildProvenanceModel(doc(aonb))
    const raw = doc(aonb).facts
    expect(m.currentFacts).toHaveLength(raw.filter((f) => f.current).length)
    expect(m.historicFactCount).toBe(raw.filter((f) => !f.current).length)
    // organisation changed from D1342 to PB202; only the current value is shown
    const orgs = m.currentFacts.filter((f) => f.field === 'organisation').map((f) => f.value)
    expect(orgs).toEqual(['government-organisation:PB202'])
  })

  test('a resource collected from two endpoints counts for both', () => {
    const m = buildProvenanceModel(doc(aonb))
    const shared = 'd4f9a4c7'
    const holders = m.endpoints.filter((e) => e.resources.some((r) => r.resource.startsWith(shared)))
    expect(holders).toHaveLength(2)
  })

  test('resources are newest first and null end-dates mean in use', () => {
    const m = buildProvenanceModel(doc(aonb))
    for (const e of m.endpoints) {
      const starts = e.resources.map((r) => r.startDate ?? '')
      expect(starts).toEqual([...starts].sort().reverse())
    }
    const open = m.endpoints.flatMap((e) => e.openResources)
    expect(open.length).toBeGreaterThan(0)
  })

  test('tolerates missing optional fields', () => {
    const m = buildProvenanceModel({
      entity: 1,
      dataset: 'x',
      facts: [{ fact: 'f1', field: 'name', current: true }],
      statements: [{ fact: 'f1', resource: 'r-orphan' }],
      resources: [{ resource: 'r-orphan', endpoints: [] }],
      endpoints: [],
    })
    expect(m.currentFacts[0].value).toBe('')
    expect(m.currentFacts[0].endpoints).toEqual([])
    expect(m.unlinkedResources).toHaveLength(1)
  })
})

describe('endpoint state', () => {
  const m = buildProvenanceModel(doc(ca))
  const states = new Map<string, EndpointState>(
    m.endpoints.map((e) => [e.endpoint, endpointState(e, CA_STATUSES.get(e.endpoint), TODAY)]),
  )

  test('classifies active and ended endpoints', () => {
    expect(states.get(CA.stAlbans)).toBe('active')
    expect(states.get(CA.heCurrent)).toBe('active')
    expect(states.get(CA.heOldArcgis)).toBe('ended')
    expect(states.get(CA.heDownload)).toBe('ended')
  })

  test('unknown without a status row, active when end-date is in the future', () => {
    const ep = m.endpoints[0]
    expect(endpointState(ep, undefined, TODAY)).toBe('unknown')
    expect(endpointState(ep, { endpoint: ep.endpoint, endDate: '2099-01-01' }, TODAY)).toBe('active')
  })

  test('active-historic when an active endpoint supplies no current facts', () => {
    const ep = { ...m.endpoints[0], currentFactCount: 0 }
    expect(endpointState(ep, { endpoint: ep.endpoint }, TODAY)).toBe('active-historic')
  })

  test('flags an ended endpoint that is the only source of a current fact', () => {
    const ep = m.endpoints.find((e) => e.endpoint === CA.stAlbans)!
    expect(isOrphanedSource(ep, 'ended')).toBe(true)
    expect(isOrphanedSource(ep, 'active')).toBe(false)
  })

  test('sorts active endpoints before ended ones', () => {
    const sorted = sortEndpoints(m.endpoints, states).map((e) => states.get(e.endpoint))
    expect(sorted).toEqual(['active', 'active', 'ended', 'ended'])
  })
})

describe('buildEntityGraph', () => {
  const m = buildProvenanceModel(doc(ca))
  const { nodes, edges } = buildEntityGraph(m, CA_STATUSES, TODAY)

  test('one row of endpoint → resources → facts per endpoint, then current facts and entity', () => {
    for (const type of ['sourceEndpoint', 'endpointResources', 'endpointFacts']) {
      expect(nodes.filter((n) => n.type === type)).toHaveLength(4)
    }
    expect(nodes.find((n) => n.id === FACTS_NODE_ID)).toBeDefined()
    expect(nodes.find((n) => n.type === 'entity')?.data).toMatchObject({ entity: 44000001 })
    expect(nodes).toHaveLength(14)
    // 3 per row + current facts → entity
    expect(edges).toHaveLength(13)
  })

  test('each row is chained and laid out on one line', () => {
    const hash = CA.stAlbans
    const chain = [endpointNodeId(hash), resourcesNodeId(hash), endpointFactsNodeId(hash), FACTS_NODE_ID]
    for (let i = 0; i < chain.length - 1; i++) {
      expect(edges.some((e) => e.source === chain[i] && e.target === chain[i + 1])).toBe(true)
    }
    const ys = chain.slice(0, 3).map((id) => nodes.find((n) => n.id === id)!.position.y)
    expect(new Set(ys).size).toBe(1)
  })

  test('row edges are styled by endpoint state', () => {
    const rowEdges = (hash: string) => edges.filter((e) => (e.data as { endpoint?: string })?.endpoint === hash)
    expect(rowEdges(CA.heDownload)).toHaveLength(3)
    for (const e of rowEdges(CA.heDownload)) {
      expect(e.animated).toBe(false)
      expect(e.style?.strokeDasharray).toBeDefined()
    }
    for (const e of rowEdges(CA.stAlbans)) expect(e.animated).toBe(true)
  })
})

describe('per-endpoint facts and resources', () => {
  test('lists current facts first, then superseded ones', () => {
    const m = buildProvenanceModel(doc(aonb))
    for (const e of m.endpoints) {
      const flags = e.facts.map((f) => f.current)
      expect(flags).toEqual([...flags].sort((a, b) => Number(b) - Number(a)))
      expect(e.facts.filter((f) => f.current)).toHaveLength(e.currentFactCount)
    }
    // the superseded organisation value is still visible on the endpoint that asserted it
    const superseded = m.endpoints.flatMap((e) => e.facts).filter((f) => !f.current)
    expect(superseded.map((f) => f.value)).toContain('government-organisation:D1342')
  })

  test('counts statements and resources per endpoint', () => {
    const m = buildProvenanceModel(doc(ca))
    const he = m.endpoints.find((e) => e.endpoint === CA.heDownload)!
    const name = he.facts.find((f) => f.field === 'name')!
    expect(name.resourceCount).toBe(he.resources.length)
    expect(name.statementCount).toBeGreaterThanOrEqual(name.resourceCount)
    expect(name.lastEntryDate).toBeDefined()
  })

  test('resource fact counts add up to the statements', () => {
    const d = doc(ca)
    const m = buildProvenanceModel(d)
    const seen = new Map(m.endpoints.flatMap((e) => e.resources).map((r) => [r.resource, r.factCount]))
    const total = [...seen.values()].reduce((a, b) => a + b, 0)
    expect(total).toBe(d.statements.length)
  })
})

describe('parseEntityInput', () => {
  test.each([
    ['44000001', 44000001],
    ['  44000001 ', 44000001],
    ['https://www.planning.data.gov.uk/entity/44000001', 44000001],
    ['https://www.planning.data.gov.uk/entity/44000001.json', 44000001],
    ['https://www.planning.data.gov.uk/entity/44000001?foo=1', 44000001],
    ['', null],
    ['abc', null],
    ['0', null],
    ['44000001abc', null],
  ])('%p -> %p', (input, expected) => {
    expect(parseEntityInput(input)).toBe(expected)
  })
})
