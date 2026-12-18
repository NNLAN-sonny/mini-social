import { useEffect, useState } from 'react'
import { apiRequest, writeWithCsrf } from '@/features/identity/auth-api'
import type { Alias, Category, CategoryKind } from './catalog'

type Kind = CategoryKind | 'aliases'
type Item = { id: string; name: string; productId: string | null; isActive: boolean; rowVersion: string
  sourcePhrase: string; expansionPhrase: string }
const endpoint = (kind: Kind) => kind === 'aliases' ? 'admin/search-aliases' : 'admin/catalog/'+kind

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
  const [catalog,setCatalog] = useState<{products:Category[];modules:Category[];tags:Category[];aliases:Alias[]}>()
  const [error,setError] = useState('')
  const [revision,setRevision] = useState(0)
  useEffect(() => {
    if (!enabled) return
    const controller = new AbortController()
    const read = (kind: Kind) => list(kind,controller.signal)
    const categories = (items: Item[]) => items.map(item=>({...item,productId:item.productId??undefined,active:item.isActive}))
    setError('')
    Promise.all([read('products'),read('modules'),read('tags'),read('aliases')]).then(([products,modules,tags,aliases])=>{
      if (!controller.signal.aborted) setCatalog({products:categories(products),modules:categories(modules),tags:categories(tags),
        aliases:aliases.map(row=>({...row,source:row.sourcePhrase,target:row.expansionPhrase,active:row.isActive,productId:row.productId??''}))})
    }).catch(()=>{if (!controller.signal.aborted) setError('Chưa thể tải danh mục.')})
    return () => controller.abort()
  },[enabled,revision])
  return {catalog,error,reload:()=>setRevision(value=>value+1)}
}

export async function writeCatalog(kind: Kind, item: Category | Alias | undefined, body: object) {
  try {
    const path = endpoint(kind)+(item ? '/'+item.id : '')
    const response = await writeWithCsrf(path,item?'PATCH':'POST',{
      ...(item && {rowVersion:item.rowVersion,isActive:item.active}),...body,
    })
    if (response.ok) return ''
    const problem = await response.json()
    return String(problem.title || 'Chưa thể lưu danh mục.')
  } catch { return 'Chưa thể kết nối để lưu danh mục.' }
}
