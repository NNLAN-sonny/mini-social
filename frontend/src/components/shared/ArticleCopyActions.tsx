import { useState } from 'react'
import { useHref } from 'react-router'
import { Copy, Link2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'

export function ArticleCopyActions({ code }: { code: number }) {
  const href = useHref('/articles/' + code)
  const [notice, setNotice] = useState('')
  const [manual, setManual] = useState<{ label: string; value: string }>()
  async function copy(value: string, label: string) {
    try {
      await navigator.clipboard.writeText(value)
      setManual(undefined)
      setNotice('Đã sao chép ' + label + '.')
    } catch {
      setNotice('Không thể sao chép tự động. Chọn ô bên dưới và nhấn Ctrl+C để sao chép.')
      setManual({ label, value })
    }
  }
  return <div className="article-copy stack compact">
    <div className="actions">
      <Button variant="ghost" title="Sao chép mã" aria-label="Sao chép mã" onClick={() => void copy(String(code), 'mã bài')}>#{code}<Copy size={15} aria-hidden="true" /></Button>
      <Button variant="outline" onClick={() => void copy(new URL(href, window.location.href).href, 'liên kết')}><Link2 size={16} aria-hidden="true" />Sao chép liên kết</Button>
    </div>
    {notice && <p className="muted" role="status">{notice}</p>}
    {manual && <label className="field">{manual.label === 'mã bài' ? 'Mã bài để sao chép' : 'Liên kết để sao chép'}
      <Input readOnly value={manual.value} onFocus={event => event.target.select()} />
    </label>}
  </div>
}
