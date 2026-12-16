export type NoticeText = { title: string; summary: string; scope: string }
export type Incident = NoticeText & {
  id: number
  code: number
  pinnedAt: number | null
  updatedAt: number
  resolvedAt: number | null
  version: number
}

const defaultTime = Date.parse('2026-12-15T09:15:00+07:00')
export const defaultIncident: Incident = {
  id: 1, code: 123, title: 'Lưu đơn hàng phản hồi chậm',
  summary: 'Một số lượt lưu đơn bán hàng chờ lâu sau khi bấm Lưu.',
  scope: 'VACOM Bán hàng · Đơn hàng', pinnedAt: defaultTime, updatedAt: defaultTime, resolvedAt: null, version: 1,
}
