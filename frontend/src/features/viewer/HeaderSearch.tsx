import { useEffect, useState } from 'react'
import { useLocation, useNavigate } from 'react-router'
import { SearchCombobox } from './SearchCombobox'

export function HeaderSearch() {
  const { pathname, search } = useLocation()
  const navigate = useNavigate()
  const [query, setQuery] = useState(() => pathname === '/search' ? new URLSearchParams(search).get('q') ?? '' : '')

  useEffect(() => {
    if (pathname === '/search') setQuery(new URLSearchParams(search).get('q') ?? '')
  }, [pathname, search])

  return <SearchCombobox
    variant="header"
    value={query}
    onChange={setQuery}
    filters={new URLSearchParams()}
    onSubmit={() => {
      const trimmed = query.trim()
      navigate(trimmed ? '/search?q=' + encodeURIComponent(trimmed) : '/search')
    }}
  />
}
