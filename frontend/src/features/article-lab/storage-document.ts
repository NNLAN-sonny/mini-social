import type { JSONContent } from '@tiptap/core'

export type InlineUpload = { file: File; uploadKey: string }

export function inlineImageIds(doc:JSONContent):Set<string> {
  const ids=new Set<string>()
  const visit=(node:JSONContent)=>{if(['labImage','labFile'].includes(node.type??'')&&node.attrs?.attachmentId)ids.add(node.attrs.attachmentId);node.content?.forEach(visit)}
  visit(doc)
  return ids
}

/** Resolve placeholders by identity, so typing and moving blocks cannot shift the insertion point. */
export function resolveInlineUpload(doc: JSONContent, key: string, attachment?: { id: string; name: string; mime?:string }): JSONContent {
  return { ...doc, content: doc.content?.flatMap(node => {
    if (node.type === 'labImageUpload' && node.attrs?.uploadKey === key) {
      return attachment ? [{ type: attachment.mime&&!attachment.mime.startsWith('image/')?'labFile':'labImage', attrs: { attachmentId: attachment.id, src: '', alt: attachment.name } }] : []
    }
    return [node.content ? resolveInlineUpload(node, key, attachment) : node]
  }) }
}

export function hasInlineUpload(doc: JSONContent, key?: string): boolean {
  return (doc.type === 'labImageUpload' && (key === undefined || doc.attrs?.uploadKey === key))
    || Boolean(doc.content?.some(node => hasInlineUpload(node, key)))
}
