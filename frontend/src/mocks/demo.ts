import { create } from 'zustand'

export const scenarios = {
  standard: 'Có sự cố đang diễn ra',
  unpinned: 'Không có sự cố ghim',
  fiveNotices: 'Nạp năm sự cố ghim mẫu',
  empty: 'Kho hướng dẫn trống',
  degraded: 'Tìm kiếm suy giảm',
  error: 'Lỗi tìm kiếm, thử lại',
} as const
export type Scenario = keyof typeof scenarios
type Role = 'Viewer' | 'Admin'
type DemoState = {
  role: Role
  scenario: Scenario
  version: number
  setRole: (role: Role) => void
  setScenario: (scenario: Scenario) => void
  reset: () => void
}
const saved = sessionStorage.getItem('vacom-scenario')
const initialScenario = saved && Object.hasOwn(scenarios, saved) ? saved as Scenario : 'standard'

export const useDemo = create<DemoState>((set) => ({
  role: sessionStorage.getItem('vacom-role') === 'Admin' ? 'Admin' : 'Viewer',
  scenario: initialScenario,
  version: 0,
  setRole(role) {
    sessionStorage.setItem('vacom-role', role)
    set({ role })
  },
  setScenario(scenario) {
    sessionStorage.setItem('vacom-scenario', scenario)
    set((state) => ({ scenario, version: state.version + 1 }))
  },
  reset() {
    sessionStorage.removeItem('vacom-role')
    sessionStorage.removeItem('vacom-scenario')
    set((state) => ({ role: 'Viewer', scenario: 'standard', version: state.version + 1 }))
  },
}))
