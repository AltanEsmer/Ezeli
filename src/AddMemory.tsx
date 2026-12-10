import { type FormEvent, useEffect, useRef, useState } from 'react'
import { t } from './i18n.ts'
import { added } from './memory.ts'
import { usePopup } from './popup.ts'
import { useLayer } from './route.ts'
import { useSessionEnded, type Person } from './session.ts'
import { supabase } from './supabase.ts'
import './styles/add.css'

type Draft = { id: string; file: File }
const bucket = supabase.storage.from('photos')

// Add memory: the photo form as a popup over the stage (a sheet on a narrow window), one history entry. It stays mounted
// while closed, so the photos chosen and the text typed are still there when it opens again. After a save the stage
// goes to the new memory: under the popup while more photos wait, and through the Back step once the last is saved.
export function AddMemory({ person, stage, onSessionLost }: { person: Person; stage: boolean; onSessionLost: () => void }) {
  const [drafts, setDrafts] = useState<Draft[]>([])
  const left = useRef(drafts)
  left.current = drafts
  const shown = useLayer() === 'add'
  const dialog = useRef<HTMLDivElement>(null)
  const close = useRef<HTMLButtonElement>(null)
  const checkSession = useSessionEnded(onSessionLost)
  const back = () => history.back()
  usePopup(shown, dialog, close, back, '.ts-add')
  const saved = (id: string) => {
    setDrafts(left.current = left.current.filter((draft) => draft.id !== id))
    const over = history.state?.layer
    // A save can end after the friend closed the popup, or opened something over it or went to another page: the
    // stage moves only when it is what they are looking at.
    if (over !== 'add' || left.current.length) return added(`manual:${id}`, stage && (!over || over === 'add'))
    addEventListener('popstate', () => added(`manual:${id}`, true), { once: true })
    history.back()
  }

  return (
    <div ref={dialog} className="add" role={shown ? 'dialog' : undefined} aria-modal={shown || undefined} aria-label={t.addMemory} hidden={!shown}>
      <div className="ask-head">
        <h2>{t.addMemory}</h2>
        <button ref={close} aria-label={t.close} onClick={back}>×</button>
      </div>
      <div className="add-body">
        <label className="add-pick">
          <input className="ts-live" type="file" accept="image/*" multiple onChange={(event) => {
            const selected = Array.from(event.currentTarget.files ?? [], (file) => ({ id: crypto.randomUUID(), file }))
            setDrafts((current) => [...current, ...selected])
            event.currentTarget.value = ''
          }} />
          {t.choosePhotos}
        </label>
        {!drafts.length && <p className="add-hint">{t.addHint}</p>}
        {drafts.map((draft) => (
          <PhotoDraft key={draft.id} draft={draft} personId={person.id} onFailed={() => void checkSession()}
            onRemove={() => setDrafts((current) => current.filter(({ id }) => id !== draft.id))} onSaved={() => saved(draft.id)} />
        ))}
      </div>
    </div>
  )
}

function PhotoDraft({ draft, personId, onFailed, onRemove, onSaved }: {
  draft: Draft; personId: string; onFailed: () => void; onRemove: () => void; onSaved: () => void
}) {
  const [preview, setPreview] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<'format' | 'save' | null>(null)
  const saving = useRef(false)
  useEffect(() => {
    const url = URL.createObjectURL(draft.file)
    setPreview(url)
    return () => URL.revokeObjectURL(url)
  }, [draft.file])

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (saving.current) return
    const fields = new FormData(event.currentTarget)
    const at = new Date(String(fields.get('at')))
    if (!Number.isFinite(at.getTime())) return
    saving.current = true
    setBusy(true)
    setError(null)
    try {
      const { captureLocation } = await import('./captureLocation.ts')
      const location = await captureLocation(draft.file)
      const sizes = await webPhotos(draft.file).catch(() => null)
      if (!sizes) {
        setError('format')
        return
      }
      const [view, thumb] = sizes
      const prefix = `manual/${personId}/${draft.id}`
      await saveFile(`${prefix}-view.webp`, view.blob)
      await saveFile(`${prefix}-thumb.webp`, thumb.blob)
      const published = await supabase.rpc('import_photo', {
        p_id: draft.id,
        p_at: at.toISOString(),
        p_timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
        p_place: String(fields.get('place')).trim(),
        p_comment: String(fields.get('caption')).trim(),
        p_width: view.width,
        p_height: view.height,
        p_latitude: location?.latitude ?? null,
        p_longitude: location?.longitude ?? null,
      })
      if (published.error) throw published.error
      onSaved()
    } catch {
      setError('save')
      onFailed()
    } finally {
      saving.current = false
      setBusy(false)
    }
  }

  return (
    <form className="add-draft" onSubmit={(event) => void save(event)}>
      <figure>
        {preview && <img src={preview} alt="" />}
        <figcaption>{draft.file.name}</figcaption>
      </figure>
      <fieldset disabled={busy} aria-label={draft.file.name}>
        <label className="add-field">{t.takenAt}<input name="at" type="datetime-local" required /></label>
        <label className="add-field">{t.photoPlace}<input name="place" maxLength={160} /></label>
        <label className="add-field">{t.photoCaption}<textarea name="caption" rows={2} maxLength={2000} /></label>
        <div className="add-actions">
          <button className="btn" type="submit">{busy ? t.savingPhoto : t.savePhoto}</button>
          <button type="button" onClick={onRemove}>{t.cancelPhoto}</button>
        </div>
        {error && <p role="alert">{error === 'format' ? t.photoFormat : t.saveFailed}</p>}
      </fieldset>
    </form>
  )
}

async function saveFile(path: string, blob: Blob) {
  const uploaded = await bucket.upload(path, blob, { contentType: 'image/webp' })
  if (!uploaded.error) return
  // A prior attempt can store the file before losing its connection.
  const existing = await bucket.createSignedUrl(path, 60)
  if (existing.error) throw uploaded.error
}

async function webPhotos(file: File) {
  const bitmap = await createImageBitmap(file)
  try {
    const view = await encode(bitmap, 1600)
    const thumb = Math.max(view.width, view.height) <= 720 ? view : await encode(bitmap, 720)
    return [view, thumb] as const
  } finally {
    bitmap.close()
  }
}

async function encode(bitmap: ImageBitmap, longestSide: number) {
  const canvas = document.createElement('canvas')
  const scale = Math.min(1, longestSide / Math.max(bitmap.width, bitmap.height))
  canvas.width = Math.max(1, Math.round(bitmap.width * scale))
  canvas.height = Math.max(1, Math.round(bitmap.height * scale))
  const context = canvas.getContext('2d')
  if (!context) throw new Error('Canvas is unavailable')
  context.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
  let blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/webp', 0.86))
  // Safari decodes WebP but canvas can return PNG when asked to encode it.
  if (blob?.type !== 'image/webp') {
    const { default: encodeWebp } = await import('@jsquash/webp/encode.js')
    blob = new Blob([await encodeWebp(context.getImageData(0, 0, canvas.width, canvas.height), { quality: 86 })], { type: 'image/webp' })
  }
  if (blob.size > 5242880) throw new Error('Could not encode photo')
  return { blob, width: canvas.width, height: canvas.height }
}
