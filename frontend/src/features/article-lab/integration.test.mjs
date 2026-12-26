import test from 'node:test'
import assert from 'node:assert/strict'
import { articleEditorFormat, publicationIssues, sectionHeading } from './document.ts'
import { prepareLocalImport } from './import-local.ts'

const blank={type:'doc',content:[{type:'paragraph'}]}
const paragraph=text=>({type:'paragraph',content:[{type:'text',text}]})
test('published/freeform draft selection follows the revision and legacy defaults remain structured',()=>{
  assert.equal(articleEditorFormat({draft:null,currentPublicSummary:{articleFormat:'freeform'}}),'freeform')
  assert.equal(articleEditorFormat({draft:{articleFormat:'structured'},currentPublicSummary:{articleFormat:'freeform'}}),'structured')
  assert.equal(articleEditorFormat({draft:{articleFormat:'freeform'},currentPublicSummary:{articleFormat:'structured'}}),'freeform')
  assert.equal(articleEditorFormat({draft:{},currentPublicSummary:null}),'structured')
})
test('publish validation uses semantic sections for freeform and separate fields for legacy',()=>{
  const content={title:'Hướng dẫn',articleFormat:'freeform',descriptionDoc:blank,resolutionDoc:blank,
    contentDoc:{type:'doc',content:[...sectionHeading('description'),paragraph('Màn hình lỗi'),...sectionHeading('resolution'),paragraph('Kiểm tra kết nối')]}}
  assert.deepEqual(publicationIssues(content),[])
  assert.equal(publicationIssues({...content,contentDoc:blank}).length,1)
  assert.equal(publicationIssues({...content,title:''})[0],'Tiêu đề')
  assert.equal(publicationIssues({...content,articleFormat:'structured'}).length,2)
  assert.deepEqual(publicationIssues({...content,articleFormat:'structured',descriptionDoc:{type:'doc',content:[paragraph('Lỗi')]},resolutionDoc:{type:'doc',content:[paragraph('Sửa')]}}),[])
})
test('explicit local transfer copies text and files, replacing embedded bytes with upload placeholders',()=>{
  const local={title:'Bài thử',contentDoc:{type:'doc',content:[paragraph('Giữ nguyên chữ'),{type:'labImage',attrs:{src:'data:image/png;base64,AQID',alt:'screen.png'}}]},files:[{name:'log.txt',type:'text/plain',blob:new Blob(['log'])}]}
  const result=prepareLocalImport(local)
  assert.equal(result.uploads.length,2)
  assert.equal(result.doc.content[1].type,'labImageUpload')
  assert.equal(result.doc.content[0].content[0].text,'Giữ nguyên chữ')
  assert.equal(JSON.stringify(result.doc).includes('base64'),false)
  assert.equal(local.contentDoc.content[1].attrs.src,'data:image/png;base64,AQID')
  assert.equal(result.uploads[0].file.size,3)
  assert.equal(result.uploads[1].file.name,'log.txt')
})
test('local transfer rejects remote references and unsupported files before creation',()=>{
  assert.throws(()=>prepareLocalImport({title:'x',contentDoc:{type:'doc',content:[{type:'labImage',attrs:{src:'https://outside/image.png'}}]},files:[]}),/Ảnh/)
  assert.throws(()=>prepareLocalImport({title:'x',contentDoc:blank,files:[{name:'x.exe',type:'application/octet-stream',blob:new Blob(['x'])}]}),/không hỗ trợ/)
})
