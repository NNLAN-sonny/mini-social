import type { JSONContent } from '@tiptap/core'

export const freeformVersion = 2
export const sectionLabels = { description: 'Mô tả lỗi', resolution: 'Phương án xử lý' } as const
export type SectionKind = keyof typeof sectionLabels

export function sectionHeading(kind: SectionKind): JSONContent[] {
  return [{ type: 'heading', attrs: { level: 1, sectionKind: kind }, content: [{ type: 'text', text: sectionLabels[kind] }] }, { type: 'paragraph' }]
}

function text(node: JSONContent): string {
  if (node.type === 'text') return node.text ?? ''
  return (node.content ?? []).map(text).join(['paragraph', 'heading'].includes(node.type ?? '') ? '' : '\n')
}

/** A section ends at the next H1. Labels are presentation; sectionKind is its identity. */
export function freeformSections(doc: JSONContent) {
  const result: Record<SectionKind, JSONContent[]> = { description: [], resolution: [] }
  const counts: Record<SectionKind, number> = { description: 0, resolution: 0 }
  let active: SectionKind | undefined
  for (const node of doc.content ?? []) {
    if (node.type === 'heading' && node.attrs?.level === 1) {
      const kind = node.attrs?.sectionKind
      active = kind === 'description' || kind === 'resolution' ? kind : undefined
      if (active) counts[active]++
    } else if (active) result[active].push(node)
  }
  return { documents: result, counts }
}

export function freeformPublicationIssues(doc: JSONContent): string[] {
  return text(doc).trim() ? [] : ['Bổ sung nội dung bài viết.']
}

export function publicationIssues(content:{title:string;articleFormat?:'structured'|'freeform';contentDoc?:JSONContent;descriptionDoc:JSONContent;resolutionDoc:JSONContent}|null|undefined):string[] {
  if(!content)return []
  return [!content.title.trim()?'Tiêu đề':'',...(content.articleFormat==='freeform'
    ? content.contentDoc ? freeformPublicationIssues(content.contentDoc) : ['Thiếu nội dung bài viết.']
    : [!text(content.descriptionDoc).trim()?'Mô tả lỗi':'',!text(content.resolutionDoc).trim()?'Phương án xử lý':''])].filter(Boolean)
}

export function articleEditorFormat(article:{draft:{articleFormat?:string}|null;currentPublicSummary:{articleFormat?:string}|null}):'structured'|'freeform' {
  return (article.draft ? article.draft.articleFormat : article.currentPublicSummary?.articleFormat)==='freeform'?'freeform':'structured'
}
