import type { ComponentProps } from 'react'
import { Slot } from 'radix-ui'
import { cn } from '@/lib/utils'
import './card.css'

// Use the existing panel and spacing tokens for forms, articles and navigation cards.
export function Card({asChild=false,className,...props}:ComponentProps<'div'> & {asChild?:boolean}) {
  const Component=asChild?Slot.Root:'div'
  return <Component data-slot="card" className={cn('panel stack',className)} {...props}/>
}
export function CardHeader({className,...props}:ComponentProps<'header'>) {
  return <header data-slot="card-header" className={cn('stack compact',className)} {...props}/>
}
export function CardTitle({className,...props}:ComponentProps<'h2'>) {
  return <h2 data-slot="card-title" className={className} {...props}/>
}
export function CardDescription({className,...props}:ComponentProps<'p'>) {
  return <p data-slot="card-description" className={cn('muted',className)} {...props}/>
}
export function CardContent({className,...props}:ComponentProps<'div'>) {
  return <div data-slot="card-content" className={cn('stack',className)} {...props}/>
}
export function CardFooter({className,...props}:ComponentProps<'footer'>) {
  return <footer data-slot="card-footer" className={cn('actions',className)} {...props}/>
}
