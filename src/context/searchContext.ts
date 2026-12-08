import { createContext, useContext } from 'react'

export type SearchMode = 'endpoint' | 'entity'

export type SearchContextValue = {
  mode: SearchMode
  setMode: (mode: SearchMode) => void
  endpointUrl: string
  setEndpointUrl: (url: string) => void
  entityInput: string
  setEntityInput: (input: string) => void
  /** Switch to endpoint mode with this URL, e.g. from a source endpoint node. */
  traceEndpoint: (url: string) => void
}

export const SearchContext = createContext<SearchContextValue | null>(null)

export function useSearch(): SearchContextValue {
  const ctx = useContext(SearchContext)
  if (!ctx) throw new Error('useSearch must be used within SearchProvider')
  return ctx
}

/** Endpoint-mode accessor kept for existing nodes. */
export function useEndpointUrl() {
  const { endpointUrl, setEndpointUrl } = useSearch()
  return { endpointUrl, setEndpointUrl }
}
