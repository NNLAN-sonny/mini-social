import { cn } from '@/lib/utils'
import { useEffect, useId, useRef, type ComponentProps, type ReactNode } from 'react'

/** Native modal: traps focus, makes the page inert and restores the opening control. */
export function Modal({ title, children, onClose, busy = false }: {
  title: string
  children: ReactNode
  onClose: () => void
  busy?: boolean
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  const titleId = useId()
  useEffect(() => {
    const element = dialog.current
    const opener = document.activeElement
    element?.showModal()
    return () => {
      element?.close()
      if (opener instanceof HTMLElement && opener.isConnected) opener.focus({ preventScroll: true })
    }
  }, [])
  return <dialog ref={dialog} className="workflow-dialog" aria-labelledby={titleId}
    aria-busy={busy} onCancel={event => { event.preventDefault(); if (!busy) onClose() }}
    onKeyDown={event => {
      if (event.key !== 'Tab') return
      const controls = Array.from(event.currentTarget.querySelectorAll<HTMLElement>(
        'button:not(:disabled), a[href], input:not(:disabled), select:not(:disabled), textarea:not(:disabled), summary, [tabindex]:not([tabindex="-1"])',
      )).filter(element => element.getClientRects().length > 0)
      const first = controls[0], last = controls.at(-1)
      if (first && last && (event.shiftKey ? document.activeElement === first : document.activeElement === last)) {
        event.preventDefault()
        const target = event.shiftKey ? last : first
        target.focus()
      }
    }}>
    <div className="stack compact">
      <h2 id={titleId}>{title}</h2>
      {children}
    </div>
  </dialog>
}

export function ModalActions({className,...props}:ComponentProps<'div'>) {
  return <div className={cn('actions',className)} {...props}/>
}
