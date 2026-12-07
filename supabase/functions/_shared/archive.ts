import { createClient } from 'npm:@supabase/supabase-js@2.119.0'

export const headers = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-client-info',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Expose-Headers': 'Retry-After',
  'Cache-Control': 'no-store',
}

export function failure(status: number, error: string, extraHeaders?: Record<string, string>) {
  return Response.json({ error }, { status, headers: { ...headers, ...extraHeaders } })
}

export function postOnly(request: Request) {
  if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers })
  if (request.method !== 'POST') return failure(405, 'method_not_allowed', { Allow: 'POST, OPTIONS' })
}

export async function openArchive(authorization: string, unavailable: string) {
  const url = Deno.env.get('SUPABASE_URL')
  const anonKey = Deno.env.get('SUPABASE_ANON_KEY')
  if (!url || !anonKey) return failure(503, unavailable)

  const supabase = createClient(url, anonKey, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    global: { headers: { Authorization: authorization } },
  })
  const person = await supabase.rpc('current_person')
  if (person.status === 401 || person.status === 403 || (!person.error && !person.data?.length)) {
    return failure(401, 'invalid_session')
  }
  if (person.error) return failure(503, unavailable)
  return supabase
}
