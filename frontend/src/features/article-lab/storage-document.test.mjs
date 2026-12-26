import test from 'node:test'
import assert from 'node:assert/strict'
import { hasInlineUpload, resolveInlineUpload } from './storage-document.ts'

const pending = key => ({type:'labImageUpload',attrs:{uploadKey:key}})
const paragraph = value => ({type:'paragraph',content:[{type:'text',text:value}]})
test('out-of-order uploads resolve their own blocks after text changes and moves',()=>{
  const original={type:'doc',content:[pending('second'),paragraph('Nội dung vừa gõ'),{type:'blockquote',content:[pending('first')]}]}
  const first=resolveInlineUpload(original,'first',{id:'file-1',name:'one.png'})
  assert.equal(hasInlineUpload(first,'first'),false)
  assert.equal(hasInlineUpload(first,'second'),true)
  assert.equal(first.content[2].content[0].attrs.attachmentId,'file-1')
  const complete=resolveInlineUpload(first,'second',{id:'file-2',name:'two.png'})
  assert.equal(hasInlineUpload(complete),false)
  assert.deepEqual(complete.content[1],paragraph('Nội dung vừa gõ'))
  assert.equal(complete.content[0].attrs.src,'')
  assert.equal(JSON.stringify(complete).includes('data:'),false)
  assert.equal(original.content[2].content[0].type,'labImageUpload')
})
test('cancel removes only the target placeholder and a late result cannot resurrect it',()=>{
  const value={type:'doc',content:[pending('a'),paragraph('Giữ nguyên'),pending('b')]}
  const removed=resolveInlineUpload(value,'a')
  assert.deepEqual(removed.content,[paragraph('Giữ nguyên'),pending('b')])
  assert.deepEqual(resolveInlineUpload(removed,'a',{id:'late',name:'late.png'}),removed)
})
