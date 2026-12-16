import type { ReactNode } from 'react'
import { Info, TriangleAlert } from 'lucide-react'

export function State({ title, children, error = false }: { title: string; children?: ReactNode; error?: boolean }) {
  const Icon = error ? TriangleAlert : Info
  return <section className="panel state" role={error ? 'alert' : 'status'}>
    <span className="icon-tile"><Icon size={21} /></span>
    <h2>{title}</h2>
    {children}
  </section>
}
