import { Button } from '@/components/ui/button'
import { useState, type ReactElement, type ReactNode } from 'react'
import { Ellipsis, LayoutGrid, List } from 'lucide-react'
import { Popover } from 'radix-ui'
import './admin-grid.css'

export function useGridView(page: 'accounts' | 'articles' | 'catalog' | 'questions' | 'handbook' | 'incidents' | 'search') {
  const key = 'vacom.view.' + page
  const [grid, setGrid] = useState(() => {
    try { return (localStorage.getItem(key) ?? (page === 'search' ? 'list' : 'grid')) === 'grid' } catch { return page !== 'search' }
  })
  function select(next: boolean) {
    setGrid(next)
    try { localStorage.setItem(key, next ? 'grid' : 'list') } catch { /* Session only */ }
  }
  const listLabel = page === 'articles' ? 'Dạng bảng' : 'Dạng danh sách'
  const toggle = <div className="view-switch" role="group" aria-label="Kiểu hiển thị">
    <button type="button" title="Dạng lưới" aria-label="Dạng lưới" aria-pressed={grid} onClick={()=>select(true)}><LayoutGrid size={17}/></button>
    <button type="button" title={listLabel} aria-label={listLabel} aria-pressed={!grid} onClick={()=>select(false)}><List size={18}/></button>
  </div>
  return { grid, toggle }
}

export function GridSkeleton() {
  return <div className="admin-grid" role="status" aria-label="Đang tải">
    {[1,2,3].map(id=><div key={id} className="panel grid-placeholder" aria-hidden="true"/>)}
  </div>
}

export function CardActions({label,children,showText=false,open,onOpenChange,trigger,header,wide=false}:{
  label:string;children:ReactNode;showText?:boolean;open?:boolean;onOpenChange?:(open:boolean)=>void
  trigger?:ReactElement;header?:ReactNode;wide?:boolean
}) {
  return <Popover.Root open={open} onOpenChange={onOpenChange}>
    {trigger ? <Popover.Trigger asChild>{trigger}</Popover.Trigger>
      : <Popover.Trigger asChild><Button type="button" variant={showText?'outline':'ghost'} aria-label={label} title="Thao tác khác">
        {showText ? 'Thao tác khác' : <Ellipsis size={19}/>}
      </Button></Popover.Trigger>}
    <Popover.Portal>
      <Popover.Content align="end" sideOffset={4} collisionPadding={10} className="panel grid-popover" aria-label={label} data-wide={wide || undefined}>
        {header && <div className="grid-popover-header">{header}</div>}
        {children}
      </Popover.Content>
    </Popover.Portal>
  </Popover.Root>
}

export function StatusPill({tone,children}:{tone:'good'|'warning'|'disabled'|'neutral';children:ReactNode}) {
  return <span className="grid-status" data-tone={tone}>{children}</span>
}
