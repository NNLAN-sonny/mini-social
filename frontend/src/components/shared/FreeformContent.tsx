import type { Attachment } from '@/mocks/articles'
import type { RichDocument } from './richText'
import { LabRichPreview } from '@/features/article-lab/LabRichEditor'
import { PrivateAttachment } from './PrivateAttachment'

export function FreeformContent({document,files=[]}:{document:RichDocument;files?:Attachment[]}) {
  const inline = new Set<string>()
  const visit = (node:RichDocument) => {
    if (['labImage','labFile'].includes(node.type??'') && node.attrs?.attachmentId) inline.add(`/api/v1/files/${node.attrs.attachmentId}/content`)
    node.content?.forEach(visit)
  }
  visit(document)
  const attachments=files.filter((file,index)=>!inline.has(file.src)&&files.findIndex(item=>item.src===file.src)===index)
  return <>
    <LabRichPreview value={document} />
    {attachments.length>0 && <section className="stack compact" aria-label="Tệp đính kèm"><h2>Tệp đính kèm</h2>
      {attachments.map(file=><PrivateAttachment key={file.src} file={file} />)}
    </section>}
  </>
}
