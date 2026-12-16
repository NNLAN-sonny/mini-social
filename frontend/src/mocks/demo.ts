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
  switchMode: () => void
  setScenario: (scenario: Scenario) => void
  reset: () => void
}

export const useDemo = create<DemoState>((set) => ({
  viewMode: localStorage.getItem('vacom-view-mode') === 'demo' ? 'demo' : 'interface',
  scenario: 'standard',
  version: 0,
  switchMode() {
    set((state) => {
      const viewMode = state.viewMode === 'demo' ? 'interface' : 'demo'
      localStorage.setItem('vacom-view-mode', viewMode)
      return { viewMode, scenario: 'standard', version: state.version + 1 }
    })
  },
  setScenario(scenario) {
    set((state) => state.viewMode === 'demo' ? { scenario, version: state.version + 1 } : state)
  },
  reset() {
    set((state) => ({ scenario: 'standard', version: state.version + 1 }))
  },
}))
