import { Buffer } from 'node:buffer'
import { failure, headers, openArchive, postOnly } from '../_shared/archive.ts'
import { generateJson } from '../_shared/groq.ts'

const uuid = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i
const prompt = 'Ezeli için gündelik ve akıcı Türkçeyle kısa bir alternatif hikâye yaz. Fotoğrafta açıkça seçilebilen bir nesneyi herkesin bildiği adıyla söyle. Bu nesne olayları etkilesin. Varsayım verilmişse hikâyeyi ona göre kur. Uydurma sözcük ve kimlik tahmini kullanma. Yalnızca JSON döndür. "visualDetail" nesneyi tarif eden kısa bir isim tamlaması, "title" bir “Ya …?” başlığı, "story" birbiriyle bağlantılı üç kurgu cümlesi olsun. Nesnenin tarifini hikâyede aynen kullan.'
const verifyPrompt = 'Bir fotoğraf ve kısa bir Türkçe kurgu alacaksın. "visible" yalnızca nesne türü ve belirtilen rengin fotoğrafta açıkça göründüğü durumda true olsun. "coherent" yalnızca hikâye doğal, anlaşılır Türkçeyle yazılmışsa, belirtilen nesne olayları etkiliyorsa ve varsa kullanıcının varsayımı hikâyede gerçekleşiyorsa true olsun. Kurgudaki hayalî olayların fotoğrafta görünmesi gerekmez. Emin değilsen ilgili alana false yaz. Yalnızca visible ve coherent alanları olan, ikisi de boolean bir JSON nesnesi döndür.'
const sentences = new Intl.Segmenter('tr', { granularity: 'sentence' })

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
    const supabase = await openArchive(authorization, 'what_if_unavailable')
    if (supabase instanceof Response) return supabase

    // The UI's photo identifier is its message UUID. Hidden photos lose their rows.
    const findPhoto = () => supabase.from('photos').select('view_path').eq('message_id', photoId).maybeSingle()
    const photo = await findPhoto()
    if (photo.error) return failure(503, 'what_if_unavailable')
    if (!photo.data) return failure(404, 'photo_not_found')
    const viewPath = photo.data.view_path

    const groqKey = Deno.env.get('GROQ_API_KEY')
    if (!groqKey) return failure(503, 'what_if_unavailable')

    const image = await supabase.storage.from('photos').download(viewPath)
    if (image.error) return failure(503, 'what_if_unavailable')
    const bytes = Buffer.from(await image.data.arrayBuffer())
    if (!bytes.length) return failure(503, 'what_if_unavailable')
    const imageUrl = `data:image/webp;base64,${bytes.toString('base64')}`
    const imagePart = { type: 'image_url', image_url: { url: imageUrl } } as const
    // A cached image may outlive its photo row or the caller's session.
    const checkPhoto = async () => {
      const current = await findPhoto()
      if (current.error) return failure(503, 'what_if_unavailable')
      if (current.data?.view_path !== viewPath) return failure(404, 'photo_not_found')
    }
    const beforeDraft = await checkPhoto()
    if (beforeDraft) return beforeDraft

    const premise = typeof question === 'string' ? question.trim() : ''
    const story = await generateJson(groqKey, [
      { role: 'system', content: prompt },
      {
        role: 'user',
        content: [
          { type: 'text', text: premise ? `Hikâye varsayımı: ${premise}` : 'Hikâyeyi yalnızca fotoğraftan hareketle yaz.' },
          imagePart,
        ],
      },
    ], { temperature: 0.3 })
    if (story instanceof Response) return story
    const { title, story: draft, visualDetail } = story
    if (typeof title !== 'string' || !/^Ya\s.+\?$/iu.test(title.trim()) ||
        typeof draft !== 'string' || [...sentences.segment(draft.trim())].length !== 3 ||
        typeof visualDetail !== 'string' || !visualDetail.trim() || visualDetail.length > 80 ||
        !draft.toLocaleLowerCase('tr').includes(visualDetail.trim().toLocaleLowerCase('tr'))) {
      return failure(502, 'generation_failed')
    }

    const beforeVerification = await checkPhoto()
    if (beforeVerification) return beforeVerification
    const verification = await generateJson(groqKey, [
      { role: 'system', content: verifyPrompt },
      { role: 'user', content: [{ type: 'text', text: JSON.stringify({ visualDetail, story: draft, premise: premise || undefined }) }, imagePart] },
    ], { temperature: 0, maxCompletionTokens: 48 })
    if (verification instanceof Response) return verification
    if (verification.visible !== true || verification.coherent !== true) return failure(502, 'generation_failed')
    const beforeReply = await checkPhoto()
    if (beforeReply) return beforeReply
    return Response.json({ photoId, title: title.trim(), story: draft.trim() }, { headers })
  } catch {
    return failure(502, 'what_if_unavailable')
  }
})
