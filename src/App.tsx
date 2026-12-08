import FlowCanvas from './components/FlowCanvas'
import EntityCanvas from './components/EntityCanvas'
import Toolbar from './components/Toolbar'
import SearchProvider from './context/SearchProvider'
import { useSearch } from './context/searchContext'

function Canvas() {
  const { mode } = useSearch()
  return mode === 'entity' ? <EntityCanvas /> : <FlowCanvas />
}

export default function App() {
  return (
    <SearchProvider>
      <Toolbar />
      <Canvas />
    </SearchProvider>
  )
}
