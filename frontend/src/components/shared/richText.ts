import type { JSONContent } from '@tiptap/core'

export type RichDocument = JSONContent
export const richTextVersion = 1

export function fromLines(lines: string[], numbered = false): RichDocument {
  const paragraphs = lines.map((line): JSONContent => ({
    type: 'paragraph', ...(line ? { content: [{ type: 'text', text: line }] } : {}),
  }))
  return { type: 'doc', content: numbered && paragraphs.length
    ? [{ type: 'orderedList', content: paragraphs.map((paragraph) => ({ type: 'listItem', content: [paragraph] })) }]
    : paragraphs.length ? paragraphs : [{ type: 'paragraph' }] }
}

export function documentText(node: RichDocument): string {
  if (node.type === 'text') return node.text ?? ''
  if (node.type === 'hardBreak') return '\n'
  const children = node.content ?? []
  return children.map(documentText).join(node.type === 'paragraph' || node.type === 'heading' ? '' : '\n')
}

export function safeLink(value: unknown): string | undefined {
  if (typeof value !== 'string') return
  try {
    const url = new URL(value)
    if (['https:', 'http:', 'mailto:'].includes(url.protocol)) return url.href
  } catch { /* Liên kết không hợp lệ. */ }
}
