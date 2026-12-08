import { createContext, useContext } from 'react'

/** Which current fact is selected in the entity-search graph, if any. */
export type EntitySelection = {
  selectedFact: string | null
  setSelectedFact: (fact: string | null) => void
  /** Endpoint hashes asserting the selected fact (empty when none selected). */
  highlightedEndpoints: Set<string>
}

export const EntitySelectionContext = createContext<EntitySelection>({
  selectedFact: null,
  setSelectedFact: () => {},
  highlightedEndpoints: new Set(),
})

export function useEntitySelection(): EntitySelection {
  return useContext(EntitySelectionContext)
}

/** True when a fact is selected and this endpoint's row doesn't supply it. */
export function useRowDimmed(endpoint: string): boolean {
  const { selectedFact, highlightedEndpoints } = useEntitySelection()
  return selectedFact != null && !highlightedEndpoints.has(endpoint)
}
