import { useCallback, useEffect, useMemo, useState } from 'react'
import type { ReactNode } from 'react'
import { SearchContext } from './searchContext'
import type { SearchMode } from './searchContext'

/** Deep links: ?entity=44000001 opens entity search, ?endpoint=<url> opens endpoint search. */
function initialSearch(): { mode: SearchMode; endpointUrl: string; entityInput: string } {
  const params = new URLSearchParams(window.location.search)
  const entity = params.get('entity') ?? ''
  const endpoint = params.get('endpoint') ?? ''
  return { mode: entity ? 'entity' : 'endpoint', endpointUrl: endpoint, entityInput: entity }
}

export default function SearchProvider({ children }: { children: ReactNode }) {
  const [initial] = useState(initialSearch)
  const [mode, setMode] = useState<SearchMode>(initial.mode)
  const [endpointUrl, setEndpointUrl] = useState(initial.endpointUrl)
  const [entityInput, setEntityInput] = useState(initial.entityInput)

  // Keep the URL in sync so the current search can be shared. Debounced and
  // replaceState (not pushState) so typing doesn't flood history or trip
  // browser rate limits on history updates.
  useEffect(() => {
    const id = window.setTimeout(() => {
      const url = new URL(window.location.href)
      url.searchParams.delete('entity')
      url.searchParams.delete('endpoint')
      const value = (mode === 'entity' ? entityInput : endpointUrl).trim()
      if (value) url.searchParams.set(mode, value)
      if (url.href !== window.location.href) window.history.replaceState(null, '', url)
    }, 300)
    return () => window.clearTimeout(id)
  }, [mode, endpointUrl, entityInput])

  const traceEndpoint = useCallback((url: string) => {
    setEndpointUrl(url)
    setMode('endpoint')
  }, [])

  const value = useMemo(
    () => ({ mode, setMode, endpointUrl, setEndpointUrl, entityInput, setEntityInput, traceEndpoint }),
    [mode, endpointUrl, entityInput, traceEndpoint],
  )

  return <SearchContext.Provider value={value}>{children}</SearchContext.Provider>
}
