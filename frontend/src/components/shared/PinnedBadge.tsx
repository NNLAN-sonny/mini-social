import { Pin } from 'lucide-react'
import { Link } from 'react-router'

export function PinnedBadge({ className = '', linked = false }: { className?: string; linked?: boolean }) {
  const content = <><Pin size={14} aria-hidden="true" /> Sự cố đang diễn ra</>
  return linked
    ? <Link className={'pinned-badge ' + className} to="/incidents" title="Xem sự cố đang diễn ra">{content}</Link>
    : <span className={'pinned-badge ' + className}>{content}</span>
}
