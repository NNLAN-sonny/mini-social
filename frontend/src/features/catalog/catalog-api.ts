import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useIdentity } from '@/features/identity/identity'
import { apiRequest, writeWithCsrf } from '@/features/identity/auth-api'
import type { Alias, Category, CategoryKind } from './catalog'

type Kind = CategoryKind | 'aliases'
type Item = { id: string; name: string; productId: string | null; isActive: boolean; rowVersion: string
  sourcePhrase: string; expansionPhrase: string }
const endpoint = (kind: Kind) => kind === 'aliases' ? 'admin/search-aliases' : 'admin/catalog/'+(kind === 'articleTypes' ? 'article-types' : kind)

async function list(kind: Kind, signal: AbortSignal) {
  const items: Item[] = []
  for (let page=1; ; page++) {
    const response = await apiRequest(endpoint(kind)+'?includeInactive=true&pageSize=100&page='+page,{signal})
    if (!response.ok) throw new Error('Chưa thể tải danh mục.')
    const data = await response.json() as {items:Item[]; total:number}
    items.push(...data.items)
    if (!data.items.length || items.length >= data.total) return items
  }
}

export function useDatabaseCatalog(enabled: boolean) {
  const userId = useIdentity(state => state.remoteUser?.id)
  const client = useQueryClient()
  const queryKey = ['admin-catalog', userId] as const
  const query = useQuery({
    queryKey,
    enabled: enabled && Boolean(userId),
    staleTime: 30_000,
    queryFn: async ({ signal }) => {
      const read = (kind: Kind) => list(kind, signal)
      const categories = (items: Item[]) => items.map(item => ({...item, productId: item.productId ?? undefined, active: item.isActive}))
      const [products, modules, tags, articleTypes, aliases] = await Promise.all([
        read('products'), read('modules'), read('tags'), read('articleTypes'), read('aliases'),
      ])
      return {
        articleTypes: categories(articleTypes), products: categories(products), modules: categories(modules), tags: categories(tags),
        aliases: aliases.map(row => ({...row, source: row.sourcePhrase, target: row.expansionPhrase,
          active: row.isActive, productId: row.productId ?? ''})),
      }
    },
  })
  return {
    catalog: query.data,
    error: query.isError ? 'Chưa thể tải danh mục.' : '',
    reload: () => Promise.all([client.invalidateQueries({ queryKey }),client.invalidateQueries({queryKey:['article-types']})]),
  }
}

export async function writeCatalog(kind: Kind, item: Category | Alias | undefined, body: object) {
  try {
    const path = endpoint(kind)+(item ? '/'+item.id : '')
    const response = await writeWithCsrf(path,item?'PATCH':'POST',{
      ...(item && {rowVersion:item.rowVersion,isActive:item.active}),...body,
    })
    if (response.ok) return ''
    const problem = await response.json()
    return ({already_exists:'Tên này đã có trong danh mục.',concurrency_conflict:'Danh mục đã được thay đổi ở nơi khác. Tải lại và thử lại.',invalid_name:'Nhập tên từ 1 đến 100 ký tự.'} as Record<string,string>)[problem.code ?? problem.title] ?? String(problem.title || 'Chưa thể lưu danh mục.')
  } catch { return 'Chưa thể kết nối để lưu danh mục.' }
}
