import { FilterBar, SearchBar } from "./ResponseSearchBar"
import { MAX_MATCHES } from "../../../lib/response/textSearch"

export function BodyBars({ filter, search }) {
  return (
    <>
      {filter.hasFilterBar && (
        <FilterBar
          path={filter.path}
          onPathChange={filter.setPath}
          error={filter.error}
          className={!filter.isShown && filter.path === '' ? '[@media(max-height:700px)]:hidden max-sm:hidden' : undefined}
        />
      )}

      {search.isOpen && search.canSearch && (
        <SearchBar
          query={search.query}
          onQueryChange={search.setQuery}
          index={search.activeMatch}
          count={search.matches.length}
          capped={search.matches.length >= MAX_MATCHES}
          isCounting={search.isCounting}
          onStep={search.step}
          onClose={search.close}
        />
      )}
    </>
  )
}
