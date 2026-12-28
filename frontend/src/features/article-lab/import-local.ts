import type { JSONContent } from '@tiptap/core'
import type { InlineUpload } from './storage-document'

type LocalArticle = {title:string;contentDoc:JSONContent;files:{name:string;type:string;blob:Blob}[]}
export function prepareLocalImport(article:LocalArticle) {
  const uploads:InlineUpload[]=[]
  function visit(node:JSONContent):JSONContent {
    if(node.type==='labImage'){
      const match=String(node.attrs?.src??'').match(/^data:(image\/(?:png|jpeg|webp));base64,([A-Za-z0-9+/=\r\n]+)$/)
      if(!match)throw new Error('Ảnh trong bài thử chưa chuyển được. Chỉ hỗ trợ ảnh PNG, JPEG và WebP lưu trên trình duyệt.')
      const bytes=Uint8Array.from(atob(match[2]),char=>char.charCodeAt(0))
      const uploadKey=crypto.randomUUID()
      const ext=match[1]==='image/jpeg'?'jpg':match[1].split('/')[1]
      uploads.push({uploadKey,file:new File([bytes],`anh-chuyen-${uploadKey}.${ext}`,{type:match[1]})})
      return {type:'labImageUpload',attrs:{uploadKey}}
    }
    return {...node,...(node.content?{content:node.content.map(visit)}:{})}
  }
  const doc=visit(article.contentDoc)
  uploads.push(...article.files.map(file=>({file:new File([file.blob],file.name,{type:file.type}),uploadKey:''})))
  if(uploads.length>20||uploads.some(item=>item.file.size>20*1024*1024)||uploads.reduce((sum,item)=>sum+item.file.size,0)>100*1024*1024)
    throw new Error('Bài thử vượt giới hạn 20 tệp, 20 MiB/tệp hoặc tổng 100 MiB. Bỏ bớt tệp trước khi chuyển.')
  if(uploads.some(item=>!item.file.size||! /\.(pdf|docx|txt|png|jpe?g|webp)$/i.test(item.file.name)))
    throw new Error('Có tệp rỗng hoặc không hỗ trợ. Kiểm tra tệp đính kèm trước khi chuyển.')
  return {title:article.title,doc,uploads}
}
