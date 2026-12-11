import { type RefObject, useEffect } from 'react'

// A popup that holds the focus while it is shown: `first` gets it, Tab stays inside, Escape closes it unless
// another dialog is over it (the full-screen photo, the menu), and the focus goes back to the button that opened
// it, or to `fallback` (a selector) when that one is gone.
export function usePopup(shown: boolean, dialog: RefObject<HTMLElement | null>, first: RefObject<HTMLElement | null>, onClose: () => void, fallback: string) {
  useEffect(() => {
    if (!shown) return
    const opener = document.activeElement as HTMLElement | null
    first.current?.focus()
    const onKey = (event: KeyboardEvent) => {
      if ([...document.querySelectorAll('[role="dialog"]')].some((each) => each !== dialog.current)) return
      if (event.key === 'Escape') return onClose()
      if (event.key !== 'Tab') return
      const inside = [...dialog.current!.querySelectorAll<HTMLElement>('button:not(:disabled), textarea:not(:disabled), input:not(:disabled), a[href], [tabindex="0"]')].filter((each) => each.tabIndex >= 0 && each.offsetParent)
      const active = document.activeElement as HTMLElement
      const atEdge = active === inside[event.shiftKey ? 0 : inside.length - 1]
      // Cycle in readers even when the browser's native Tab order skips buttons.
      if (!dialog.current!.matches('.reader') && dialog.current!.contains(active) && !atEdge) return
      const here = inside.indexOf(active)
      const next = event.shiftKey ? (here <= 0 ? inside.length - 1 : here - 1) : (here + 1) % inside.length
      event.preventDefault()
      inside[next]?.focus()
    }
    window.addEventListener('keydown', onKey)
    return () => {
      window.removeEventListener('keydown', onKey)
      ;(opener?.isConnected ? opener : document.querySelector<HTMLElement>(fallback))?.focus()
    }
  }, [shown]) // eslint-disable-line react-hooks/exhaustive-deps
}
