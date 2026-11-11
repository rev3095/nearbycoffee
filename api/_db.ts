// Supabase(PostgREST) 공통 호출 — 서버 전용. 키: SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY
// SDK 없이 fetch 로 REST 를 부른다. 키가 없으면 공유 기능은 꺼진 것으로 응답한다.

export class DbError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message)
  }
}

export const dbEnabled = () => Boolean(process.env.SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY)

export async function db<T>(path: string, init: RequestInit & { prefer?: string } = {}): Promise<{ data: T; count?: number }> {
  const url = process.env.SUPABASE_URL
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY
  if (!url || !key) throw new DbError(503, '공유 DB 가 아직 연결되지 않았습니다.')

  const res = await fetch(`${url.replace(/\/$/, '')}/rest/v1/${path}`, {
    ...init,
    headers: {
      apikey: key,
      authorization: `Bearer ${key}`,
      'content-type': 'application/json',
      ...(init.prefer ? { prefer: init.prefer } : {}),
      ...init.headers,
    },
  })
  if (!res.ok) {
    const body = await res.text()
    console.error('[db]', res.status, body.slice(0, 300))
    throw new DbError(res.status >= 500 ? 502 : 400, res.status === 400 ? '입력값을 확인해 주세요.' : 'DB 오류가 발생했습니다.')
  }
  const range = res.headers.get('content-range') // 예: 0-9/42
  const count = range?.includes('/') ? Number(range.split('/')[1]) : undefined
  const text = await res.text()
  return { data: (text ? JSON.parse(text) : null) as T, count }
}

/** PostgREST in.(...) 필터용 값 인용 */
export const inList = (values: string[]) => `(${values.map((v) => `"${v.replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"`).join(',')})`

/** 요청자 IP 를 그대로 저장하지 않고 해시만 남긴다 (도배 방지용) */
export async function ipHash(request: Request): Promise<string> {
  const ip = (request.headers.get('x-forwarded-for') ?? '').split(',')[0].trim() || 'local'
  const salt = process.env.SUPABASE_SERVICE_ROLE_KEY ?? ''
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`${salt.slice(-16)}:${ip}`))
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('')
}

/** 최근 24시간 동안 이 기기·IP 가 쓴 행 수 */
export async function recentCount(table: string, device: string, ip: string): Promise<number> {
  const since = new Date(Date.now() - 86400_000).toISOString()
  const q = (col: string, v: string) =>
    db<unknown[]>(`${table}?select=id&${col}=eq.${encodeURIComponent(v)}&created_at=gte.${since}&limit=1`, {
      prefer: 'count=exact',
    }).then((r) => r.count ?? 0)
  const [a, b] = await Promise.all([q('device', device), q('ip_hash', ip)])
  return Math.max(a, b)
}

export const validDevice = (d: unknown): d is string => typeof d === 'string' && /^[a-zA-Z0-9-]{8,64}$/.test(d)
export const validKey = (k: unknown): k is string => typeof k === 'string' && k.length >= 1 && k.length <= 200
