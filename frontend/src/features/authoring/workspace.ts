import { create } from 'zustand'
import { articles, type Article, type Attachment } from '@/mocks/articles'

export type Section = 'description' | 'resolution'
export type Upload = Attachment & {
  id: string
  size: number
  status: 'pending' | 'ready' | 'rejected' | 'failed'
  reason?: string
}
export type Draft = {
  title: string
  description: string
  resolution: string
  descriptionList: boolean
  resolutionList: boolean
  descriptionFiles: Upload[]
  resolutionFiles: Upload[]
  product: string
  module: string
  version: string
  tags: string[]
  error: string
  alternativePhrases: string
}

export function draftFromArticle(article?: Article): Draft {
  const asUploads = (files?: Attachment[]): Upload[] =>
    (files || []).map((file) => ({ ...file, id: crypto.randomUUID(), size: 0, status: 'ready' }))
  return {
    title: article?.title ?? '', description: article?.description ?? '', resolution: article?.steps.join('\n') ?? '',
    descriptionList: article?.descriptionList ?? false, resolutionList: article?.resolutionList ?? true,
    descriptionFiles: asUploads(article?.descriptionFiles), resolutionFiles: asUploads(article?.resolutionFiles),
    product: article?.product ?? '', module: article?.module ?? '', version: article?.version ?? '',
    tags: article?.tags ?? [], error: article?.error ?? '', alternativePhrases: article?.alternativePhrases ?? '',
  }
}

export function articleFromDraft(code: number, draft: Draft): Article {
  const { resolution, descriptionFiles, resolutionFiles, ...fields } = draft
  const ready = (files: Upload[]) => files.filter((file) => file.status === 'ready')
    .map(({ name, src, caption, kind }) => ({ name, src, caption, kind }))
  return {
    ...fields, code, state: 'draft', published: '', title: draft.title.trim(),
    steps: resolution.split('\n').map((line) => line.trim()).filter(Boolean),
    descriptionFiles: ready(descriptionFiles), resolutionFiles: ready(resolutionFiles),
  }
}

type SavedDraft = { content: Draft; version: number; updatedAt: number }
type SaveResult = { code: number; version: number } | null
type Workspace = {
  items: Article[]
  drafts: Record<number, SavedDraft>
  indexing: Record<number, number>
  nextCode: number
  epoch: number
  dirty: boolean
  save(code: number | undefined, expected: number, content: Draft): SaveResult
  publish(code: number, expected: number, content: Draft, waitForIndex: boolean): boolean
  simulateConflict(code: number, expected: number): void
  setDirty(dirty: boolean): void
  reset(): void
}

const initialDrafts = () => Object.fromEntries(articles.filter((item) => item.state === 'draft')
  .map((item) => [item.code, { content: draftFromArticle(item), version: 1, updatedAt: 0 }]))
const objectUrls = new Set<string>()

export function uploadUrl(file: File) {
  const url = URL.createObjectURL(file)
  objectUrls.add(url)
  return url
}

export const useWorkspace = create<Workspace>((set, get) => ({
  items: articles, drafts: initialDrafts(), indexing: {}, nextCode: Math.max(...articles.map((item) => item.code)) + 1,
  epoch: 0, dirty: false,
  setDirty: (dirty) => set({ dirty }),
  save(code, expected, content) {
    const state = get()
    const saved = code === undefined ? undefined : state.drafts[code]
    if ((saved?.version ?? 0) !== expected) return null
    const assigned = code ?? state.nextCode
    const version = expected + 1
    const existing = state.items.some((item) => item.code === assigned)
    set({
      drafts: { ...state.drafts, [assigned]: { content, version, updatedAt: Date.now() } },
      items: existing ? state.items : [...state.items, articleFromDraft(assigned, content)],
      nextCode: code === undefined ? assigned + 1 : state.nextCode,
    })
    return { code: assigned, version }
  },
  publish(code, expected, content, waitForIndex) {
    const state = get()
    if (state.drafts[code]?.version !== expected || !expected) return false
    const { [code]: publishedDraft, ...drafts } = state.drafts
    if (!publishedDraft) return false
    const date = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Ho_Chi_Minh', dateStyle: 'short' }).format(new Date())
    const next = { ...articleFromDraft(code, content), state: 'published' as const, published: date, verifiedBy: 'Nguyễn Minh Anh' }
    const marker = Date.now()
    set({ drafts, items: state.items.map((item) => item.code === code ? next : item),
      indexing: waitForIndex ? { ...state.indexing, [code]: marker } : state.indexing })
    if (waitForIndex) window.setTimeout(() => {
      set((current) => {
        if (current.indexing[code] !== marker) return current
        const { [code]: completed, ...indexing } = current.indexing
        return completed === marker ? { indexing } : current
      })
    }, 8000)
    return true
  },
  simulateConflict(code, expected) {
    const state = get()
    const saved = state.drafts[code]
    if (!saved || saved.version !== expected) return
    set({ drafts: { ...state.drafts, [code]: {
      ...saved, version: expected + 1, updatedAt: Date.now(),
      content: { ...saved.content, title: 'Tiêu đề đã được Admin khác cập nhật' },
    } } })
  },
  reset() {
    objectUrls.forEach((url) => URL.revokeObjectURL(url))
    objectUrls.clear()
    set((state) => ({ items: articles, drafts: initialDrafts(), indexing: {}, dirty: false,
      nextCode: Math.max(...articles.map((item) => item.code)) + 1, epoch: state.epoch + 1 }))
  },
}))
