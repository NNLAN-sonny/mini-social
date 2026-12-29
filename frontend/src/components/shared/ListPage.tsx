import type { ReactNode } from 'react'
import { cn } from '@/lib/utils'

export function ListPage({title,actions,label,children,busy,className}:{
  title:string;actions?:ReactNode;label:string;children:ReactNode;busy?:boolean;className?:string
}) {
  return <div className={cn('stack',className)}>
    <header className="panel admin-heading">
      <h1>{title}</h1>
      {actions}
    </header>
    <section className="panel stack compact" aria-label={label} aria-busy={busy}>
      {children}
    </section>
  </div>
}
