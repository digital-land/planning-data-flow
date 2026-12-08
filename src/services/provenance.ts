// Entity provenance documents published to the files CDN:
//   https://files.planning.data.gov.uk/entity-provenance/{entity}.json
//
// The CDN does not currently send CORS headers, so in dev requests go through
// the Vite `/files` proxy. Override with VITE_FILES_URL to point elsewhere.
const BASE_URL =
  import.meta.env.VITE_FILES_URL ??
  (import.meta.env.DEV ? '/files' : 'https://files.planning.data.gov.uk')

// ---- Types ----------------------------------------------------------------

export type ProvenanceFact = {
  fact: string
  field: string
  value?: string
  'reference-entity'?: number | string
  'entry-date'?: string
  priority?: number
  current?: boolean
}

/** A single assertion of a fact by a resource. */
export type ProvenanceStatement = {
  fact: string
  resource: string
  'entry-date'?: string
  'entry-number'?: number
  priority?: number
}

export type ProvenanceResource = {
  resource: string
  /** Endpoint hashes the resource was collected from (usually one). */
  endpoints: string[]
  'start-date'?: string | null
  'end-date'?: string | null
}

export type ProvenanceSource = {
  organisation?: string
  licence?: string
  'documentation-url'?: string
}

export type ProvenanceEndpoint = {
  endpoint: string
  'endpoint-url': string
  sources: ProvenanceSource[]
}

export type EntityProvenance = {
  entity: number
  dataset: string
  facts: ProvenanceFact[]
  statements: ProvenanceStatement[]
  resources: ProvenanceResource[]
  endpoints: ProvenanceEndpoint[]
}

export class ProvenanceNotFoundError extends Error {
  constructor(entity: number) {
    super(`No provenance found for entity ${entity}. It may not exist or may have been retired.`)
    this.name = 'ProvenanceNotFoundError'
  }
}

// ---- API ------------------------------------------------------------------

export function provenanceUrl(entity: number): string {
  return `${BASE_URL}/entity-provenance/${entity}.json`
}

/**
 * Fetch the provenance document for an entity.
 * The bucket returns 403 (not 404) for keys that don't exist.
 */
export async function fetchEntityProvenance(
  entity: number,
  signal?: AbortSignal,
): Promise<EntityProvenance> {
  const url = new URL(provenanceUrl(entity), window.location.origin)
  const response = await fetch(url.toString(), {
    headers: { Accept: 'application/json' },
    signal,
  })

  if (response.status === 403 || response.status === 404) {
    throw new ProvenanceNotFoundError(entity)
  }
  if (!response.ok) {
    throw new Error(`Files CDN error ${response.status}: ${response.statusText}`)
  }

  return (await response.json()) as EntityProvenance
}
