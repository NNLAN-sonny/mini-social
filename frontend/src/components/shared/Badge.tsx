import type { ComponentProps } from 'react'
import { cn } from '@/lib/utils'

export function Badge({tone='default',className,...props}:ComponentProps<'span'> & {tone?:'default'|'success'|'warning'}) {
  return <span className={cn('status-badge',tone!=='default'&&'badge-'+tone,className)} {...props}/>
}
