import { type RefObject, useEffect } from 'react'

// Hold focus in the popup and give it back to its opener, or to an explicit return target.
export function usePopup(shown: boolean, dialog: RefObject<HTMLElement | null>, first: RefObject<HTMLElement | null>, onClose: () => void, restore: string | RefObject<HTMLElement | null>) {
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
      // Cycle through reader and Ask Ezeli controls even when native Tab skips buttons.
      if (!dialog.current!.matches('.ask, .reader') && dialog.current!.contains(active) && !atEdge) return
      const here = inside.indexOf(active)
      const next = event.shiftKey ? (here <= 0 ? inside.length - 1 : here - 1) : (here + 1) % inside.length
      event.preventDefault()
      inside[next]?.focus()
    }
    window.addEventListener('keydown', onKey)
    return () => {
      window.removeEventListener('keydown', onKey)
      const target = typeof restore === 'string' ? (opener?.isConnected ? opener : document.querySelector<HTMLElement>(restore)) : restore.current
      target?.focus()
    }
  }, [shown]) // eslint-disable-line react-hooks/exhaustive-deps
}
