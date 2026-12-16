import type { Article } from '@/mocks/articles'
import type { Incident, NoticeText } from '@/mocks/incidents'
export type { Incident, NoticeText } from '@/mocks/incidents'
import { useDemo, type Scenario } from '@/mocks/demo'
import { useWorkspace } from '@/features/authoring/workspace'

export const noticeLimits = { title: 200, summary: 500, scope: 300 } as const
type Mutation = { kind: 'edit'; text: NoticeText } | { kind: 'unpin' | 'resolve' }
type Result = 'ok' | 'stale' | 'unavailable'

const fiveCodes = [123, 126, 127, 122, 121]
const buildIncident = (id: number, code: number, time: number): Incident => ({
  id, code, title: '', summary: '', scope: '', pinnedAt: time, updatedAt: time, resolvedAt: null, version: 1,
})

export function pinNotice(code: number): Result {
  if (useDemo.getState().role !== 'Admin' || !useWorkspace.getState().items.some((item) => item.code === code && item.state === 'published')) return 'unavailable'
  const { incidents, nextIncidentId } = useWorkspace.getState()
  const active = incidents.find((item) => item.code === code && item.resolvedAt === null)
  if (active?.pinnedAt == null) {
    const now = Date.now()
    if (active) useWorkspace.setState({ incidents: incidents.map((item) => item.id === active.id
      ? { ...item, pinnedAt: now, updatedAt: now, version: item.version + 1 } : item) })
    else useWorkspace.setState({ incidents: [buildIncident(nextIncidentId, code, now), ...incidents], nextIncidentId: nextIncidentId + 1 })
  }
  const demo = useDemo.getState()
  if (demo.scenario === 'unpinned') demo.setScenario('standard')
  return 'ok'
}

export function updateNotice(id: number, version: number, mutation: Mutation): Result {
  if (useDemo.getState().role !== 'Admin') return 'unavailable'
  const { incidents } = useWorkspace.getState()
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
  useWorkspace.setState({ incidents: incidents.map((item) => item.id === id
    ? { ...item, ...change, updatedAt: now, version: version + 1 } : item) })
  return 'ok'
}

export function loadFiveNotices() {
  const { incidents, nextIncidentId } = useWorkspace.getState()
  const now = Date.now()
  const updates = [...incidents]
  let id = nextIncidentId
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
  useWorkspace.setState({ incidents: updates, nextIncidentId: id })
}

if (useDemo.getState().scenario === 'fiveNotices') loadFiveNotices()

export function noticeText(incident: Incident, article?: Article): NoticeText {
  return {
    title: incident.title || article?.title || `Sự cố liên quan bài ${incident.code}`,
    summary: incident.summary || [...(article?.description.trim().replace(/\s+/g, ' ') ?? '')].slice(0, 300).join(''),
    scope: incident.scope || 'Phạm vi chưa xác định',
  }
}

export function usePublicNotices() {
  const incidents = useWorkspace((state) => state.incidents)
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

