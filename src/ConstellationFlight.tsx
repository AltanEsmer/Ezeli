import { type ReactNode, useLayoutEffect, useRef, useState } from 'react'
import { t } from './i18n.ts'
import { follow, timelinePath } from './route.ts'
import './styles/constellation-flight.css'

const preferences = () => window.matchMedia('(prefers-reduced-motion: reduce)')
export const reduceFlightMotion = () => preferences().matches

export function ConstellationFlight({ destination, onReveal, onFinish, children }: {
  destination: number; onReveal: () => Promise<boolean | void>; onFinish: (unverified?: boolean) => void; children: ReactNode
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const [settling, setSettling] = useState(false)

  useLayoutEffect(() => {
    const box = dialog.current!
    const surface = canvas.current!
    const motion = preferences()
    let active = true
    let frame = 0
    let dispose: (() => void) | undefined
    const finish = (unverified?: boolean) => {
      if (!active) return
      active = false
      onFinish(unverified)
    }
    const watchMotion = () => { if (motion.matches) finish() }
    const contextLost = () => finish()
    if (motion.matches) {
      finish()
      return
    }
    motion.addEventListener('change', watchMotion)
    surface.addEventListener('webglcontextlost', contextLost)
    const startup = window.setTimeout(finish, 550)
    void import('./flightScene.ts').then(({ createFlight }) => {
      if (!active) return
      const scene = createFlight(surface, destination)
      if (!scene) return finish()
      dispose = scene.dispose
      clearTimeout(startup)
      box.showModal()
      const start = performance.now()
      let verification: 'unstarted' | 'pending' | 'checked' | 'settling' = 'unstarted'
      const advance = (now: number) => {
        if (!active) return
        const progress = Math.min((now - start) / 3980, 1)
        scene.draw(progress)
        if (progress >= 1) return finish(verification !== 'checked' && verification !== 'settling')
        if (verification === 'unstarted' && progress >= .71) {
          verification = 'pending'
          void onReveal().then((fresh) => {
            if (active && fresh) verification = 'checked'
          })
        }
        if (verification === 'checked' && progress >= .94) {
          verification = 'settling'
          setSettling(true)
        }
        frame = requestAnimationFrame(advance)
      }
      scene.draw(0)
      frame = requestAnimationFrame(advance)
    }).catch(() => finish())
    return () => {
      active = false
      clearTimeout(startup)
      cancelAnimationFrame(frame)
      motion.removeEventListener('change', watchMotion)
      surface.removeEventListener('webglcontextlost', contextLost)
      dispose?.()
      if (box.open) box.close()
    }
  }, [destination, onFinish, onReveal])

  return (
    <dialog ref={dialog} className="constellation-flight" aria-label={t.flightTitle} data-settling={settling}
      onCancel={(event) => { event.preventDefault(); onFinish() }}>
      <canvas ref={canvas} aria-hidden="true" />
      <div className="constellation-flight-actions">
        <button autoFocus className="btn" type="button" onClick={() => onFinish()}>{t.skipJourney}</button>
        <a className="btn constellation-archive" href={timelinePath} onClick={follow(timelinePath)}>{t.allMemories} <span aria-hidden="true">↗</span></a>
      </div>
      {children && <div className="constellation-flight-arrival" tabIndex={0}>{children}</div>}
    </dialog>
  )
}
