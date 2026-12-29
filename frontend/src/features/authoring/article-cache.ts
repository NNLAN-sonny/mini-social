import type { QueryClient } from '@tanstack/react-query'

export async function refreshArticleQueries(client:QueryClient,published=false,onPublicationChange?:()=>void) {
  const keys=published ? ['admin-articles','article-detail','article-cover','article-read','all-articles','questions']
    : ['admin-articles','article-detail','article-cover']
  if(published)onPublicationChange?.()
  await Promise.all([
    client.invalidateQueries({predicate:query=>keys.includes(String(query.queryKey[0]))}),
    // A cursor belongs to a published result set. Restart rather than reusing old pages.
    ...(published ? [client.resetQueries({queryKey:['search-results']})] : []),
  ])
}
