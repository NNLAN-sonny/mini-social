import { useLayoutEffect, useRef } from 'react'
import { useBlocker } from 'react-router'

// Preview is a view of the live form. A history traversal should close it before leaving the editor.
export function usePreviewNavigation(preview: boolean, close: () => void, shouldBlock: () => boolean) {
  const returning = useRef(false)
  const scroll = useRef<number | null>(null)
  const blocker = useBlocker(({ historyAction }) => {
    returning.current = preview && historyAction === 'POP'
    return returning.current || shouldBlock()
  })

  useLayoutEffect(() => {
    if (blocker.state === 'blocked' && returning.current) {
      returning.current = false
      blocker.reset()
      close()
    }
  }, [blocker, close])

  useLayoutEffect(() => {
    if (!preview && scroll.current !== null) {
      window.scrollTo(0, scroll.current)
      scroll.current = null
    }
  }, [preview])

  function openPreview(open: () => void) {
    scroll.current = window.scrollY
    open()
    window.scrollTo(0, 0)
  }

  return { openPreview, blocker: returning.current ? null : blocker }
}
