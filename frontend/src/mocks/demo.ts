import { create } from 'zustand'

export const scenarios = {
  standard: 'Có sự cố đang diễn ra',
  unpinned: 'Không có sự cố ghim',
  fiveNotices: 'Nạp năm sự cố ghim mẫu',
  empty: 'Cẩm nang chưa có bài',
  degraded: 'Tìm kiếm suy giảm',
  error: 'Lỗi tìm kiếm, thử lại',
} as const
export type Scenario = keyof typeof scenarios
type ViewMode = 'interface' | 'demo'
type DemoState = {
  viewMode: ViewMode
  scenario: Scenario
  version: number
  setScenario: (scenario: Scenario) => void
  reset: () => void
}

export const useDemo = create<DemoState>((set) => ({
  viewMode: 'interface',
  scenario: 'standard',
  version: 0,
  setScenario(scenario) {
    set((state) => state.viewMode === 'demo' ? { scenario, version: state.version + 1 } : state)
  },
  reset() {
    set((state) => ({ scenario: 'standard', version: state.version + 1 }))
  },
}))
