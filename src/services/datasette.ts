import type { EndpointStatus } from '../lib/provenanceModel'

// Datasette sends Access-Control-Allow-Origin: *, so requests go direct to
// production by default. Override with VITE_DATASETTE_URL (e.g. "/datasette"
// to use the Vite dev proxy, or another Datasette host).
const BASE_URL = import.meta.env.VITE_DATASETTE_URL ?? 'https://datasette.planning.data.gov.uk'

// ---- Types ----------------------------------------------------------------

export type DatasetteResponse<T = Record<string, unknown>> = {
  columns: string[]
  rows: unknown[][]
  ok: boolean
  truncated: boolean
  /** Rows mapped to objects using the columns array */
  items: T[]
}

// ---- SQL builder ----------------------------------------------------------

type OrderDirection = 'asc' | 'desc'

type SelectOptions = {
  from: string
  columns?: string[]
  where?: string | string[]
  orderBy?: string | { column: string; direction: OrderDirection }
  limit?: number
  offset?: number
}

/** Builds a simple SELECT statement from structured options. */
export function buildSelect(opts: SelectOptions): string {
  const cols = opts.columns?.length ? opts.columns.join(', ') : '*'

  const parts: string[] = [`select ${cols} from ${opts.from}`]

  if (opts.where) {
    const conditions = Array.isArray(opts.where) ? opts.where : [opts.where]
    parts.push(`where ${conditions.join(' and ')}`)
  }

  if (opts.orderBy) {
    if (typeof opts.orderBy === 'string') {
      parts.push(`order by ${opts.orderBy}`)
    } else {
      parts.push(`order by ${opts.orderBy.column} ${opts.orderBy.direction}`)
    }
  }

  if (opts.limit !== undefined) parts.push(`limit ${opts.limit}`)
  if (opts.offset !== undefined) parts.push(`offset ${opts.offset}`)

  return parts.join(' ')
}

// ---- Core fetch -----------------------------------------------------------

/**
 * Run a SQL query against a Datasette database.
 *
 * @param database  - e.g. "digital-land"
 * @param sql       - raw SQL string (use buildSelect() to construct)
 * @param params    - values for named `:param` placeholders in the SQL.
 *                    Datasette binds these safely, so use them for any user input.
 */
export async function query<T = Record<string, unknown>>(
  database: string,
  sql: string,
  params: Record<string, string> = {},
): Promise<DatasetteResponse<T>> {
  const url = new URL(`${BASE_URL}/${database}.json`, window.location.origin)
  url.searchParams.set('sql', sql)
  for (const [key, value] of Object.entries(params)) {
    url.searchParams.set(key, value)
  }
  url.searchParams.set('_shape', 'array') // ask datasette for array-of-objects shape

  const response = await fetch(url.toString(), {
    headers: { Accept: 'application/json' },
  })

  if (!response.ok) {
    throw new Error(`Datasette error ${response.status}: ${response.statusText}`)
  }

  // Datasette returns either rows+columns or an array depending on _shape
  // With _shape=array it returns an array of objects directly
  const data = (await response.json()) as T[] | { ok: boolean; rows: unknown[][]; columns: string[]; truncated: boolean }

  if (Array.isArray(data)) {
    return {
      ok: true,
      truncated: false,
      columns: data.length > 0 ? Object.keys(data[0] as object) : [],
      rows: (data as Record<string, unknown>[]).map((row) => Object.values(row)),
      items: data as T[],
    }
  }

  // Fallback: default rows+columns shape
  const { rows, columns, ok, truncated } = data
  const items = rows.map((row) =>
    Object.fromEntries(columns.map((col, i) => [col, row[i]])),
  ) as T[]

  return { ok, truncated, columns, rows, items }
}

// ---- Table query (filtered rows) ------------------------------------------

type TableResponse<T> = {
  columns: string[]
  rows: unknown[][]
  items: T[]
  truncated: boolean
  filtered_table_rows_count: number
}

/**
 * Query a Datasette table with simple column filters.
 * Uses the /{database}/{table}.json endpoint rather than SQL.
 */
async function queryTable<T = Record<string, unknown>>(
  database: string,
  table: string,
  filters: Record<string, string> = {},
): Promise<TableResponse<T>> {
  const url = new URL(`${BASE_URL}/${database}/${table}.json`, window.location.origin)
  for (const [col, val] of Object.entries(filters)) {
    url.searchParams.set(col, val)
  }

  const response = await fetch(url.toString(), {
    headers: { Accept: 'application/json' },
  })

  if (!response.ok) {
    throw new Error(`Datasette error ${response.status}: ${response.statusText}`)
  }

  const data = (await response.json()) as {
    columns: string[]
    rows: unknown[][]
    truncated: boolean
    filtered_table_rows_count: number
  }

  const items = data.rows.map((row) =>
    Object.fromEntries(data.columns.map((col, i) => [col, row[i]])),
  ) as T[]

  return { ...data, items }
}

// ---- Convenience queries --------------------------------------------------

export type Endpoint = {
  documentation_url: string
  end_date: string
  endpoint: string
  endpoint_url: string
  entry_date: string
  parameters: string
  plugin: string
  start_date: string
}

/** List endpoints from the endpoint table. */
export async function queryEndpoints(
  database = 'digital-land',
  opts: { limit?: number; offset?: number; where?: string } = {},
): Promise<DatasetteResponse<Endpoint>> {
  const sql = buildSelect({
    from: 'endpoint',
    columns: ['documentation_url', 'end_date', 'endpoint', 'endpoint_url', 'entry_date', 'parameters', 'plugin', 'start_date'],
    where: opts.where,
    orderBy: 'endpoint',
    limit: opts.limit ?? 100,
    offset: opts.offset,
  })
  return query<Endpoint>(database, sql)
}

export type Resource = {
  end_date: string
  entry_date: string
  resource: string
  start_date: string
}

/** List resources. */
export async function queryResources(
  database = 'digital-land',
  opts: { limit?: number; offset?: number; where?: string } = {},
): Promise<DatasetteResponse<Resource>> {
  const sql = buildSelect({
    from: 'resource',
    columns: ['resource', 'start_date', 'end_date', 'entry_date'],
    where: opts.where,
    orderBy: 'start_date',
    limit: opts.limit ?? 100,
    offset: opts.offset,
  })
  return query<Resource>(database, sql)
}

export type ResourceEndpoint = {
  rowid: number
  resource: string
  endpoint: string
}

export type LogEntry = {
  rowid: number
  content_type: string
  elapsed: string
  endpoint: string
  entry_date: string
  resource: string
  status: string
  [key: string]: unknown
}

/** Collect log entries for a given resource hash. */
export async function queryCollectLog(
  resourceHash: string,
  database = 'digital-land',
): Promise<LogEntry[]> {
  const result = await queryTable<LogEntry>(database, 'log', {
    resource: resourceHash,
  })
  return result.items
}

export type ConvertedResource = {
  rowid: number
  resource: string
  status: string
  elapsed?: string
  [key: string]: unknown
}

/** Get conversion status for a resource hash. */
export async function queryConvertedResource(
  resourceHash: string,
  database = 'digital-land',
): Promise<ConvertedResource | null> {
  const result = await queryTable<ConvertedResource>(database, 'converted_resource', {
    resource: resourceHash,
  })
  return result.items[0] ?? null
}

/** List all resources associated with an endpoint hash. */
export type FactResource = {
  rowid: number
  end_date: string
  fact: string
  entry_date: string
  entry_number: number
  priority: number
  resource: string
  start_date: string
}

/**
 * Get fact_resource rows for a given resource hash.
 * Uses the dataset slug as the database name (e.g. "article-4-direction-area").
 */
export async function queryFactResource(
  resourceHash: string,
  dataset: string,
): Promise<{ items: FactResource[]; truncated: boolean; total: number }> {
  const result = await queryTable<FactResource>(dataset, 'fact_resource', {
    'resource__exact': resourceHash,
    '_sort': 'rowid',
  })
  return { items: result.items, truncated: result.truncated, total: result.filtered_table_rows_count }
}

export type Issue = {
  rowid?: number
  entity?: number
  field?: string
  'issue-type'?: string
  dataset?: string
  resource?: string
  message?: string
  severity?: string
  [key: string]: unknown
}

/** Get issue rows for a given resource hash within a dataset. */
export async function queryIssues(
  resourceHash: string,
  dataset: string,
): Promise<{ items: Issue[]; truncated: boolean; total: number }> {
  const result = await queryTable<Issue>(dataset, 'issue', {
    'resource__exact': resourceHash,
    '_sort': 'rowid',
  })
  return { items: result.items, truncated: result.truncated, total: result.filtered_table_rows_count }
}

export type ColumnField = {
  rowid?: number
  column?: string
  dataset?: string
  resource?: string
  field?: string
  [key: string]: unknown
}

/** Get column_field rows for a given resource hash within a dataset. */
export async function queryColumnField(
  resourceHash: string,
  dataset: string,
): Promise<{ items: ColumnField[]; truncated: boolean; total: number }> {
  const result = await queryTable<ColumnField>(dataset, 'column_field', {
    'resource__exact': resourceHash,
    '_sort': 'rowid',
  })
  return { items: result.items, truncated: result.truncated, total: result.filtered_table_rows_count }
}

export async function queryResourceEndpoints(
  endpointHash: string,
  opts: { limit?: number; offset?: number } = {},
  database = 'digital-land',
): Promise<{ items: ResourceEndpoint[]; total: number }> {
  const limit = opts.limit ?? 20
  const offset = opts.offset ?? 0

  const safeHash = endpointHash.replace(/[^0-9a-f]/gi, '')

  const [result, countResult] = await Promise.all([
    query<ResourceEndpoint>(
      database,
      buildSelect({
        from: 'resource_endpoint',
        where: `endpoint = '${safeHash}'`,
        orderBy: { column: 'rowid', direction: 'desc' },
        limit,
        offset,
      }),
    ),
    query<{ count: number }>(
      database,
      `select count(*) as count from resource_endpoint where endpoint = '${safeHash}'`,
    ),
  ])

  const total = countResult.items[0]?.count ?? 0
  return { items: result.items, total }
}

// ---- Performance database -------------------------------------------------
// Summary tables built from the same parquet files that back the pipeline
// internal API's /performance endpoints.

const PERFORMANCE_DB = 'performance'

// performance.endpoint_dataset_resource_summary
export type EndpointResourceSummary = {
  organisation?: string
  organisation_name?: string
  cohort?: string
  dataset?: string
  collection?: string
  pipeline?: string
  endpoint?: string
  endpoint_url?: string
  resource?: string
  resource_start_date?: string
  resource_end_date?: string
  latest_log_entry_date?: string
  mapping_field?: string | null
  non_mapping_field?: string | null
}

/**
 * Map an endpoint URL to its dataset, organisation, endpoint hash and resource.
 * An endpoint URL can be shared by several organisations, so rows are ordered
 * most recently logged first.
 */
export async function getEndpointResourceSummary(
  endpointUrl: string,
): Promise<EndpointResourceSummary[]> {
  const result = await query<EndpointResourceSummary>(
    PERFORMANCE_DB,
    `select * from endpoint_dataset_resource_summary
     where endpoint_url = :endpoint_url
     order by latest_log_entry_date desc`,
    { endpoint_url: endpointUrl },
  )
  return result.items
}

// performance.endpoint_dataset_summary
export type EndpointHealth = {
  organisation?: string
  dataset?: string
  endpoint?: string
  endpoint_url?: string
  documentation_url?: string
  resource?: string
  latest_status?: string
  latest_exception?: string
  latest_log_entry_date?: string
  entry_date?: string
  end_date?: string
  latest_resource_start_date?: string
  resource_end_date?: string
}

/** Latest collection status for an endpoint URL. */
export async function getEndpointHealth(
  endpointUrl: string,
): Promise<EndpointHealth[]> {
  const result = await query<EndpointHealth>(
    PERFORMANCE_DB,
    `select * from endpoint_dataset_summary
     where endpoint_url = :endpoint_url
     order by latest_log_entry_date desc`,
    { endpoint_url: endpointUrl },
  )
  return result.items
}

// performance.endpoint_dataset_issue_type_summary
export type IssueTypeSummary = {
  organisation?: string
  organisation_name?: string
  dataset?: string
  endpoint?: string
  endpoint_url?: string
  resource?: string
  issue_type?: string
  field?: string
  severity?: string
  responsibility?: string
  count_issues?: number
}

/**
 * Issue counts grouped by issue type and field for a resource.
 * The table stores a placeholder row with a null issue_type for resources
 * that have no issues, so those are filtered out. A resource shared by several
 * organisations/endpoints repeats the same rows, so they are collapsed.
 */
export async function getIssueTypeSummary(
  resourceHash: string,
): Promise<IssueTypeSummary[]> {
  const result = await query<IssueTypeSummary>(
    PERFORMANCE_DB,
    `select resource, dataset, issue_type, field, severity, responsibility,
            max(count_issues) as count_issues
     from endpoint_dataset_issue_type_summary
     where resource = :resource and issue_type is not null
     group by resource, dataset, issue_type, field, severity, responsibility
     order by count_issues desc`,
    { resource: resourceHash },
  )
  return result.items
}

// ---- Endpoint status (for entity provenance) ------------------------------

/**
 * Look up whether endpoints are still active. The provenance file doesn't say.
 * - digital-land.endpoint has an end_date for every endpoint
 * - performance.endpoint_dataset_summary has the latest collection status for
 *   active endpoints only
 */
export async function getEndpointStatuses(
  endpointHashes: string[],
  dataset: string,
): Promise<Map<string, EndpointStatus>> {
  const statuses = new Map<string, EndpointStatus>()
  const CHUNK = 50 // keep request URLs well under CDN limits

  for (let i = 0; i < endpointHashes.length; i += CHUNK) {
    const chunk = endpointHashes.slice(i, i + CHUNK)
    const params: Record<string, string> = { dataset }
    const placeholders = chunk.map((hash, j) => {
      params[`e${j}`] = hash
      return `:e${j}`
    })
    const inList = placeholders.join(', ')

    const [endpoints, health] = await Promise.all([
      query<{ endpoint: string; end_date: string }>(
        'digital-land',
        `select endpoint, end_date from endpoint where endpoint in (${inList})`,
        params,
      ),
      query<{
        endpoint: string
        latest_status: string
        latest_exception: string
        latest_log_entry_date: string
      }>(
        'performance',
        `select endpoint, latest_status, latest_exception, latest_log_entry_date
         from endpoint_dataset_summary
         where endpoint in (${inList}) and dataset = :dataset`,
        params,
      ),
    ])

    for (const row of endpoints.items) {
      statuses.set(row.endpoint, { endpoint: row.endpoint, endDate: row.end_date || undefined })
    }
    for (const row of health.items) {
      const existing = statuses.get(row.endpoint) ?? { endpoint: row.endpoint }
      statuses.set(row.endpoint, {
        ...existing,
        latestStatus: row.latest_status || undefined,
        latestException: row.latest_exception || undefined,
        latestLogEntryDate: row.latest_log_entry_date || undefined,
      })
    }
  }

  return statuses
}
