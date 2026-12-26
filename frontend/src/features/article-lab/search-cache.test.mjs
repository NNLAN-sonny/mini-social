import test from 'node:test'
import assert from 'node:assert/strict'
import { QueryClient } from '@tanstack/react-query'
import { refreshArticleQueries } from '../authoring/article-cache.ts'
import { invalidateSearchSuggestions, searchSuggestionCache, searchSuggestionRevision, subscribeSearchSuggestions } from '../viewer/search-suggestion-cache.ts'

test('publication restarts paginated search and invalidates public cards and suggestions',async()=>{
  const client=new QueryClient()
  const key=['search-results','viewer','q=needle']
  client.setQueryData(key,{pages:[{nextCursor:'old-cursor'},{nextCursor:null}],pageParams:[null,'old-cursor']})
  client.setQueryData(['article-read','viewer','articles/1000'],{title:'Old snapshot'})
  client.setQueryData(['admin-articles','admin'],{items:[]})
  searchSuggestionCache.set('viewer:needle',{at:Date.now(),items:[{code:1000,title:'Old suggestion'}]})
  const revision=searchSuggestionRevision()
  let notifications=0
  const unsubscribe=subscribeSearchSuggestions(()=>notifications++)
  await refreshArticleQueries(client,true,invalidateSearchSuggestions)
  assert.equal(client.getQueryData(key),undefined)
  assert.equal(client.getQueryState(['article-read','viewer','articles/1000']).isInvalidated,true)
  assert.equal(client.getQueryState(['admin-articles','admin']).isInvalidated,true)
  assert.equal(searchSuggestionCache.size,0)
  assert.equal(searchSuggestionRevision(),revision+1)
  // An in-flight response from the previous revision must no longer be accepted.
  assert.notEqual(revision,searchSuggestionRevision())
  assert.equal(notifications,1)
  unsubscribe();client.clear()
})
test('draft saves keep published search pages and header suggestions intact',async()=>{
  const client=new QueryClient()
  const key=['search-results','viewer','q=needle']
  const pages={pages:[{nextCursor:'public-cursor'}],pageParams:[null]}
  client.setQueryData(key,pages)
  const revision=searchSuggestionRevision()
  await refreshArticleQueries(client)
  assert.deepEqual(client.getQueryData(key),pages)
  assert.equal(searchSuggestionRevision(),revision)
  client.clear()
})
