import { Slot } from 'radix-ui'
import type { ComponentProps } from 'react'
import { cva, type VariantProps } from 'class-variance-authority'
import { cn } from '@/lib/utils'

const variants = cva('button', {
  variants: { variant: { default: 'button-primary', outline: 'button-outline', ghost: 'button-ghost' } },
  defaultVariants: { variant: 'default' },
})

export function Button({ className, variant, asChild=false, ...props }: ComponentProps<'button'> & VariantProps<typeof variants> & {asChild?:boolean}) {
  const Component=asChild?Slot.Root:'button'
  return <Component className={cn(variants({ variant, className }))} {...props} />
}
