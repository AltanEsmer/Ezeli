import { type ReactNode, useEffect, useRef, useState } from 'react'
import { t } from './i18n.ts'
import { follow, timelinePath } from './route.ts'
import './styles/constellation-flight.css'

const preferences = () => window.matchMedia('(prefers-reduced-motion: reduce)')
export const reduceFlightMotion = () => preferences().matches
type Phase = 'travel' | 'arrival' | 'settling'

export function ConstellationFlight({ destination, onReveal, onFinish, children }: {
  destination: number; onReveal: () => void; onFinish: () => void; children: ReactNode
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const skip = useRef<HTMLButtonElement>(null)
  const [phase, setPhase] = useState<Phase>('travel')

  useEffect(() => {
    const box = dialog.current!
    const surface = canvas.current!
    const motion = preferences()
    let active = true
    let frame = 0
    let dispose: (() => void) | undefined
    const finish = () => {
      if (!active) return
      active = false
      onFinish()
    }
    const watchMotion = () => { if (motion.matches) finish() }
    if (motion.matches) {
      finish()
      return
    }
    motion.addEventListener('change', watchMotion)
    surface.addEventListener('webglcontextlost', finish)
    const startup = window.setTimeout(finish, 550)
    void import('./flightScene.ts').then(({ createFlight }) => {
      if (!active) return
      const scene = createFlight(surface, destination)
      if (!scene) return finish()
      dispose = scene.dispose
      clearTimeout(startup)
      box.showModal()
      skip.current?.focus()
      const start = performance.now()
      let phase: Phase = 'travel'
      const advance = (now: number) => {
        if (!active) return
        const progress = Math.min((now - start) / 3980, 1)
        scene.draw(progress)
        if (progress >= 1) return finish()
        if (phase === 'travel' && progress >= .73) {
          setPhase(phase = 'arrival')
          onReveal()
        }
        if (phase === 'arrival' && progress >= .94) setPhase(phase = 'settling')
        frame = requestAnimationFrame(advance)
      }
      scene.draw(0)
      frame = requestAnimationFrame(advance)
    }).catch(finish)
    return () => {
      active = false
      clearTimeout(startup)
      cancelAnimationFrame(frame)
      motion.removeEventListener('change', watchMotion)
      surface.removeEventListener('webglcontextlost', finish)
      dispose?.()
      if (box.open) box.close()
    }
  }, [destination, onFinish, onReveal])

  return (
    <dialog ref={dialog} className="constellation-flight" aria-label={t.flightTitle} data-phase={phase}
      onCancel={(event) => { event.preventDefault(); onFinish() }}>
      <canvas ref={canvas} aria-hidden="true" />
      <div className="constellation-flight-actions">
        <button ref={skip} className="btn" type="button" onClick={onFinish}>{t.skipJourney}</button>
        <a className="btn constellation-archive" href={timelinePath} onClick={follow(timelinePath)}>{t.allMemories} <span aria-hidden="true">↗</span></a>
      </div>
      <div className="constellation-flight-arrival" aria-hidden={phase === 'travel'}>{children}</div>
    </dialog>
  )
}
