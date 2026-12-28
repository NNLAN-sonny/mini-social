import { useSyncExternalStore } from 'react'
import { Sun, Moon } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { getTheme, setTheme, subscribeTheme } from './theme'

export function ThemeSwitcher() {
  const theme = useSyncExternalStore(subscribeTheme, getTheme)
  const dark = theme === 'dark'
  const label = dark ? 'Chuyển sang giao diện sáng' : 'Chuyển sang giao diện tối'
  const Icon = dark ? Sun : Moon
  return <Button type="button" variant="ghost" className="theme-toggle" aria-label={label} title={label}
    onClick={()=>setTheme(dark ? 'light' : 'dark')}>
    <Icon size={19} aria-hidden="true" />
  </Button>
}
