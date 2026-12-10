import { failure } from './archive.ts'

type Message = {
  role: 'system' | 'user'
  content: string | ({ type: 'text'; text: string } | { type: 'image_url'; image_url: { url: string } })[]
}

// A refused generation leaves its reason in the function log. Never the request or the completion.
function refused(reason: string) {
  console.warn(`groq: ${reason}`)
  return failure(502, 'generation_failed')
}

export async function generateJson(
  key: string,
  messages: Message[],
  options: { temperature?: number; maxCompletionTokens?: number; signal?: AbortSignal } = {},
): Promise<Record<string, unknown> | Response> {
  const timeout = AbortSignal.timeout(25_000)
  const result = await fetch('https://api.groq.com/openai/v1/chat/completions', {
    method: 'POST',
    headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
    redirect: 'error',
    signal: options.signal ? AbortSignal.any([options.signal, timeout]) : timeout,
    body: JSON.stringify({
      model: 'qwen/qwen3.8-27b',
      reasoning_effort: 'none',
      temperature: options.temperature,
      max_completion_tokens: options.maxCompletionTokens ?? 512,
      response_format: { type: 'json_object' },
      messages,
    }),
  })
  if (result.status === 429) {
    const retryAfter = result.headers.get('Retry-After')
    console.warn(`groq: rate limited, retry after ${retryAfter ?? 'unknown'}`)
    return failure(429, 'rate_limited', retryAfter ? { 'Retry-After': retryAfter } : undefined)
  }
  if (!result.ok) return refused(`status ${result.status}`)

  const completion = await result.json() as { choices?: { finish_reason?: string; message?: { content?: unknown } }[] }
  const choice = completion.choices?.[0]
  if (choice?.finish_reason !== 'stop' || typeof choice.message?.content !== 'string') {
    return refused(`finish_reason ${choice?.finish_reason}`)
  }
  const value = JSON.parse(choice.message.content)
  if (!value || typeof value !== 'object' || Array.isArray(value)) return refused('not a JSON object')
  return value
}
