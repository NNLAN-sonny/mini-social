import { create } from 'zustand'
import type { Article } from '@/mocks/articles'
import { useDemo, type Scenario } from '@/mocks/demo'
import { useWorkspace } from '@/features/authoring/workspace'

export type NoticeText = { title: string; summary: string; scope: string }
export const noticeLimits = { title: 200, summary: 500, scope: 300 } as const
export type Incident = NoticeText & {
  id: number
  code: number
  pinnedAt: number | null
  updatedAt: number
  resolvedAt: number | null
  version: number
}
type Mutation = { kind: 'edit'; text: NoticeText } | { kind: 'unpin' | 'resolve' }
type Result = 'ok' | 'stale' | 'unavailable'
type NoticeStore = {
  incidents: Incident[]
  nextId: number
  pin: (code: number) => Result
  update: (id: number, version: number, mutation: Mutation) => Result
  loadFive: () => void
  reset: () => void
}

const defaultTime = Date.parse('2026-12-15T09:15:00+07:00')
const defaultIncident: Incident = {
  id: 1, code: 123, title: 'Lưu đơn hàng phản hồi chậm',
  summary: 'Một số lượt lưu đơn bán hàng chờ lâu sau khi bấm Lưu.',
  scope: 'VACOM Bán hàng · Đơn hàng', pinnedAt: defaultTime, updatedAt: defaultTime, resolvedAt: null, version: 1,
}
const fiveCodes = [123, 126, 127, 122, 121]
const buildIncident = (id: number, code: number, time: number): Incident => ({
  id, code, title: '', summary: '', scope: '', pinnedAt: time, updatedAt: time, resolvedAt: null, version: 1,
})

export const useNotices = create<NoticeStore>((set, get) => ({
  incidents: [defaultIncident], nextId: 2,
  pin(code) {
    if (useDemo.getState().role !== 'Admin' || !useWorkspace.getState().items.some((item) => item.code === code && item.state === 'published')) return 'unavailable'
    const { incidents, nextId } = get()
    const active = incidents.find((item) => item.code === code && item.resolvedAt === null)
    if (active?.pinnedAt == null) {
      const now = Date.now()
      if (active) set({ incidents: incidents.map((item) => item.id === active.id
        ? { ...item, pinnedAt: now, updatedAt: now, version: item.version + 1 } : item) })
      else set({ incidents: [buildIncident(nextId, code, now), ...incidents], nextId: nextId + 1 })
    }
    const demo = useDemo.getState()
    if (demo.scenario === 'unpinned') demo.setScenario('standard')
    return 'ok'
  },
  update(id, version, mutation) {
    if (useDemo.getState().role !== 'Admin') return 'unavailable'
    const { incidents } = get()
    const incident = incidents.find((item) => item.id === id)
    if (!incident || incident.version !== version || incident.resolvedAt !== null) return 'stale'
    const now = Date.now()
    let change: Partial<Incident>
    if (mutation.kind === 'edit') {
      const { title, summary, scope } = mutation.text
      change = { title: title.trim(), summary: summary.trim(), scope: scope.trim() }
    } else {
      change = mutation.kind === 'resolve' ? { resolvedAt: now, pinnedAt: null } : { pinnedAt: null }
    }
    set({ incidents: incidents.map((item) => item.id === id
      ? { ...item, ...change, updatedAt: now, version: version + 1 } : item) })
    return 'ok'
  },
  loadFive() {
    const { incidents, nextId } = get()
    const now = Date.now()
    const updates = [...incidents]
    let id = nextId
    const published = useWorkspace.getState().items.filter((item) => item.state === 'published')
    fiveCodes.forEach((code, index) => {
      if (!published.some((article) => article.code === code)) return
      const time = now - index * 60_000
      const active = updates.findIndex((item) => item.code === code && item.resolvedAt === null)
      if (active < 0) updates.push(buildIncident(id++, code, time))
      else if (updates[active].pinnedAt === null) {
        const incident = updates[active]
        updates[active] = { ...incident, pinnedAt: time, updatedAt: time, version: incident.version + 1 }
      }
    })
    set({ incidents: updates, nextId: id })
  },
  reset: () => set({ incidents: [defaultIncident], nextId: 2 }),
}))

if (useDemo.getState().scenario === 'fiveNotices') useNotices.getState().loadFive()

export function noticeText(incident: Incident, article?: Article): NoticeText {
  return {
    title: incident.title || article?.title || `Sự cố liên quan bài ${incident.code}`,
    summary: incident.summary || [...(article?.description.trim().replace(/\s+/g, ' ') ?? '')].slice(0, 300).join(''),
    scope: incident.scope || 'Phạm vi chưa xác định',
  }
}

export function usePublicNotices() {
  const incidents = useNotices((state) => state.incidents)
  const articles = useWorkspace((state) => state.items)
  const scenario = useDemo((state) => state.scenario)
  return publicNotices(incidents, articles, scenario)
}

function publicNotices(incidents: Incident[], items: Article[], scenario: Scenario) {
  if (scenario === 'unpinned' || scenario === 'empty') return []
  return incidents.flatMap((incident) => {
    if (incident.resolvedAt !== null || incident.pinnedAt === null) return []
    const article = items.find((item) => item.state === 'published' && item.code === incident.code)
    return article ? [{ ...incident, ...noticeText(incident, article), pinnedAt: incident.pinnedAt }] : []
  }).sort((left, right) => right.pinnedAt - left.pinnedAt || right.id - left.id)
}

const dateTime = new Intl.DateTimeFormat('vi-VN', {
  timeZone: 'Asia/Ho_Chi_Minh', hour: '2-digit', minute: '2-digit', day: '2-digit', month: '2-digit', year: 'numeric',
})
export const noticeTime = (time: number) => dateTime.format(time)

