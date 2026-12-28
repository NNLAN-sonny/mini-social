export type ThemePreference = 'light' | 'dark'
export const themeStorageKey = 'vacom.theme'
let preference: ThemePreference = 'light'
const listeners = new Set<() => void>()

function valid(value: string | null): ThemePreference {
  return value === 'dark' ? 'dark' : 'light'
}
function apply() {
  const resolved = preference
  document.documentElement.dataset.theme = resolved
  document.documentElement.classList.toggle('dark', resolved === 'dark')
  document.documentElement.style.colorScheme = resolved
  listeners.forEach(listener => listener())
}
export const getTheme = () => preference
export function subscribeTheme(listener: () => void) {
  listeners.add(listener)
  return () => { listeners.delete(listener) }
}
export function setTheme(value: ThemePreference) {
  preference = value
  try { localStorage.setItem(themeStorageKey, value) } catch { /* Keep the selection for this session. */ }
  apply()
}
export function startTheme() {
  try { preference = valid(localStorage.getItem(themeStorageKey)) } catch { preference = 'light' }
  const storageChanged = (event: StorageEvent) => {
    if (event.storageArea && event.storageArea !== localStorage) return
    if (event.key === themeStorageKey || event.key === null) {
      preference = valid(event.newValue)
      apply()
    }
  }
  window.addEventListener('storage', storageChanged)
  apply()
  return () => {
    window.removeEventListener('storage', storageChanged)
  }
}
