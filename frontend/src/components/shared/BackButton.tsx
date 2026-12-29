import { ArrowLeft } from 'lucide-react'
import { Link, useNavigate, type To } from 'react-router'
import { cn } from '@/lib/utils'

export function BackButton({to,label='Quay lại',className}:{to?:To;label?:string;className?:string}={}) {
  const navigate = useNavigate()
  const content=<><ArrowLeft size={18} aria-hidden="true"/> {label}</>
  return <div className="actions">{to
    ? <Link className={cn('back-link',className)} to={to}>{content}</Link>
    : <button type="button" className={cn('back-link',className)} onClick={() => {
      if (typeof window.history.state?.idx === 'number' && window.history.state.idx > 0) navigate(-1)
      else navigate('/', { replace: true })
    }}>{content}</button>}</div>
}
