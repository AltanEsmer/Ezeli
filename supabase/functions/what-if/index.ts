import { Buffer } from 'node:buffer'
import { setTimeout as wait } from 'node:timers/promises'
import { failure, headers, openArchive, postOnly } from '../_shared/archive.ts'
import { generateJson } from '../_shared/groq.ts'

const uuid = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i
const prompt = 'Ezeli için gündelik ve akıcı Türkçeyle kısa bir alternatif hikâye yaz. Varsayım verilmişse başlık ve ilk cümle, varsayımda değişen olayı Türkçe olarak açıkça anlatsın. Sonraki cümlelerde bu olayın sonucu görülsün. Fotoğraftan açıkça seçilebilen ayrı bir nesneyi olaylara kat ve herkesin bildiği adıyla an. Fotoğraftaki nesne, kullanıcının belirttiği olayın yerine geçmesin. Uydurma sözcük ve kimlik tahmini kullanma. Yalnızca JSON döndür. "visualDetail" nesneyi tarif eden kısa bir isim tamlaması, "title" bir “Ya …?” başlığı, "story" birbiriyle bağlantılı üç kurgu cümlesi olsun. Nesnenin tarifini hikâyede aynen kullan.'
const requestTimeoutMs = 58_000
const sentences = new Intl.Segmenter('tr', { granularity: 'sentence' })

// The title and story of a draft that can be shown, or the name of the check it fails.
function accept({ title, story, visualDetail }: Record<string, unknown>) {
  if (typeof title !== 'string' || !/^Ya\s.+\?$/iu.test(title.trim())) return 'title'
  if (typeof story !== 'string' || [...sentences.segment(story.trim())].length !== 3) return 'sentences'
  if (typeof visualDetail !== 'string' || !visualDetail.trim() || visualDetail.length > 80) return 'detail'
  if (!story.toLocaleLowerCase('tr').includes(visualDetail.trim().toLocaleLowerCase('tr'))) return 'detail_unused'
  return { title: title.trim(), story: story.trim() }
}

Deno.serve(async (request) => {
  const method = postOnly(request)
  if (method) return method

  const authorization = request.headers.get('Authorization')
  if (!authorization || !/^Bearer \S+$/i.test(authorization)) return failure(401, 'invalid_session')

  const input = await request.json().catch(() => null) as { photoId?: unknown; question?: unknown } | null
  const photoId = input?.photoId
  const question = input?.question
  if (typeof photoId !== 'string' || !uuid.test(photoId) ||
      (question !== undefined && (typeof question !== 'string' || question.length > 500))) {
    return failure(400, 'invalid_request')
  }

  try {
    const deadline = performance.now() + requestTimeoutMs
    const timeout = AbortSignal.timeout(requestTimeoutMs)
    const signal = AbortSignal.any([request.signal, timeout])
    const supabase = await openArchive(authorization, 'what_if_unavailable')
    if (supabase instanceof Response) return supabase

    // The UI's photo identifier is its message UUID. Hidden photos lose their rows.
    const findPhoto = () => supabase.from('photos').select('thumb_path').eq('message_id', photoId).maybeSingle()
    const photo = await findPhoto()
    if (photo.error) return failure(503, 'what_if_unavailable')
    if (!photo.data) return failure(404, 'photo_not_found')
    const thumbnailPath = photo.data.thumb_path

    const groqKey = Deno.env.get('GROQ_API_KEY')
    if (!groqKey) return failure(503, 'what_if_unavailable')

    // The model reads the chosen photo from its archive thumbnail, the smallest size stored.
    const image = await supabase.storage.from('photos').download(thumbnailPath)
    if (image.error) return failure(503, 'what_if_unavailable')
    const bytes = Buffer.from(await image.data.arrayBuffer())
    if (!bytes.length) return failure(503, 'what_if_unavailable')
    const imageUrl = `data:image/webp;base64,${bytes.toString('base64')}`
    const imagePart = { type: 'image_url', image_url: { url: imageUrl } } as const
    // A cached image may outlive its photo row or the caller's session.
    const checkPhoto = async () => {
      const current = await findPhoto()
      if (current.error) return failure(503, 'what_if_unavailable')
      if (current.data?.thumb_path !== thumbnailPath) return failure(404, 'photo_not_found')
    }
    const beforeDraft = await checkPhoto()
    if (beforeDraft) return beforeDraft

    // Wait out one brief provider cooldown, so the friend does not have to ask again.
    const generate = async (messages: Parameters<typeof generateJson>[1], options: Parameters<typeof generateJson>[2]) => {
      const requestOptions = { ...options, signal }
      const result = await generateJson(groqKey, messages, requestOptions)
      if (!(result instanceof Response) || result.status !== 429) return result
      const retryAfter = result.headers.get('Retry-After') ?? ''
      if (!/^\d+$/.test(retryAfter)) return result
      const seconds = Number(retryAfter)
      const delay = seconds * 1_000 + 250
      if (seconds < 1 || seconds > 25 || delay >= deadline - performance.now()) return result

      try {
        await wait(delay, undefined, { signal })
        const unavailable = await checkPhoto()
        if (unavailable) return unavailable
        return await generateJson(groqKey, messages, requestOptions)
      } catch (error) {
        if (timeout.aborted && !request.signal.aborted) return result
        throw error
      }
    }

    const premise = typeof question === 'string' ? question.trim() : ''
    const draft = await generate([
      { role: 'system', content: prompt },
      {
        role: 'user',
        content: [
          imagePart,
          { type: 'text', text: premise ? `Kullanıcının hikâye varsayımı: ${JSON.stringify(premise)}` : 'Hikâyeyi yalnızca fotoğraftan hareketle yaz.' },
        ],
      },
    ], { temperature: 0.3 })
    if (draft instanceof Response) return draft
    const shown = accept(draft)
    if (typeof shown === 'string') {
      // Only the name of the check: no story, premise or photo reaches the log.
      console.warn(`what-if: draft refused (${shown})`)
      return failure(502, 'generation_failed')
    }
    const beforeReply = await checkPhoto()
    if (beforeReply) return beforeReply
    return Response.json({ photoId, ...shown }, { headers })
  } catch (error) {
    console.error(`what-if: ${error instanceof Error ? error.name : 'unknown error'}`)
    return failure(502, 'what_if_unavailable')
  }
})
