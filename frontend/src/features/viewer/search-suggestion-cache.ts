import type { SearchArticle } from './SearchCombobox'

export const searchSuggestionCache = new Map<string,{at:number;items:SearchArticle[]}>()
let revision=0
const listeners=new Set<()=>void>()
export const searchSuggestionRevision=()=>revision
export function subscribeSearchSuggestions(listener:()=>void) {
  listeners.add(listener)
  return ()=>{listeners.delete(listener)}
}
export function invalidateSearchSuggestions() {
  searchSuggestionCache.clear()
  revision++
  listeners.forEach(listener=>listener())
}
