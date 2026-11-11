// 공유 가격: 여러 사람이 제보한 가격의 중앙값 + 공유 리뷰 평점 요약
//   GET  /api/prices?keys=k1,k2,…   (최대 100곳)  → { enabled, cafes: { [key]: SharedCafe } }
//   POST /api/prices  { cafeKey, cafeName, menus:[{name,hot,ice,ml}], device }
import { json } from './_naver.js'
import { db, dbEnabled, DbError, inList, ipHash, recentCount, validDevice, validKey } from './_db.js'

const WINDOW_DAYS = 180
const DAILY_LIMIT = 40 // 메뉴 줄 수 기준
const MAX_KEYS = 100

interface Row {
  cafe_key: string
  menu: string
  hot: number | null
  ice: number | null
  ml: number | null
  created_at: string
}

const median = (xs: number[]) => {
  if (!xs.length) return undefined
  const s = [...xs].sort((a, b) => a - b)
  const m = Math.floor(s.length / 2)
  return s.length % 2 ? s[m] : Math.round((s[m - 1] + s[m]) / 2 / 10) * 10
}

const clean = (s: unknown, max: number) => (typeof s === 'string' ? s.trim().replace(/\s+/g, ' ').slice(0, max) : '')
const price = (v: unknown) => (typeof v === 'number' && Number.isInteger(v) && v >= 500 && v <= 30000 ? v : null)

const fail = (e: unknown) =>
  e instanceof DbError ? json({ error: e.message, enabled: e.status !== 503 }, e.status) : json({ error: '서버 오류가 발생했습니다.' }, 500)

export async function GET(request: Request): Promise<Response> {
  if (!dbEnabled()) return json({ enabled: false, cafes: {} })
  const keys = [...new Set((new URL(request.url).searchParams.get('keys') ?? '').split('\n').filter(validKey))].slice(0, MAX_KEYS)
  if (!keys.length) return json({ enabled: true, cafes: {} })

  try {
    const since = new Date(Date.now() - WINDOW_DAYS * 86400_000).toISOString()
    const [prices, reviews] = await Promise.all([
      db<Row[]>(
        `price_reports?select=cafe_key,menu,hot,ice,ml,created_at&cafe_key=in.${encodeURIComponent(inList(keys))}&created_at=gte.${since}&order=created_at.desc&limit=5000`,
      ),
      db<{ cafe_key: string; rating: number }[]>(
        `cafe_reviews?select=cafe_key,rating&cafe_key=in.${encodeURIComponent(inList(keys))}&hidden=is.false&limit=5000`,
      ),
    ])

    const cafes: Record<string, { menus: { name: string; hot?: number; ice?: number; ml?: number }[]; reports: number; updatedAt: string; rating?: number; ratingCount?: number }> = {}

    // 가게 → 메뉴 → 값 목록
    const grouped = new Map<string, Map<string, Row[]>>()
    for (const r of prices.data) {
      const byMenu = grouped.get(r.cafe_key) ?? new Map<string, Row[]>()
      byMenu.set(r.menu, [...(byMenu.get(r.menu) ?? []), r])
      grouped.set(r.cafe_key, byMenu)
    }
    for (const [key, byMenu] of grouped) {
      const menus = [...byMenu].map(([name, rows]) => ({
        name,
        hot: median(rows.flatMap((r) => (r.hot ? [r.hot] : []))),
        ice: median(rows.flatMap((r) => (r.ice ? [r.ice] : []))),
        ml: median(rows.flatMap((r) => (r.ml ? [r.ml] : []))),
      }))
      const all = [...byMenu.values()].flat()
      cafes[key] = { menus, reports: all.length, updatedAt: all[0].created_at }
    }
    for (const r of reviews.data) {
      const c = (cafes[r.cafe_key] ??= { menus: [], reports: 0, updatedAt: '' })
      const n = c.ratingCount ?? 0
      c.rating = ((c.rating ?? 0) * n + r.rating) / (n + 1)
      c.ratingCount = n + 1
    }
    return json({ enabled: true, cafes }, 200, 'public, s-maxage=30, stale-while-revalidate=300')
  } catch (e) {
    return fail(e)
  }
}

export async function POST(request: Request): Promise<Response> {
  if (!dbEnabled()) return json({ enabled: false, error: '공유 DB 가 아직 연결되지 않았습니다.' }, 503)
  try {
    const body = (await request.json().catch(() => ({}))) as Record<string, unknown>
    const { cafeKey, device } = body
    const cafeName = clean(body.cafeName, 80)
    if (!validKey(cafeKey) || !cafeName || !validDevice(device)) return json({ error: '요청 형식이 올바르지 않습니다.' }, 400)

    const rows = (Array.isArray(body.menus) ? body.menus : [])
      .slice(0, 12)
      .map((m: Record<string, unknown>) => ({
        menu: clean(m?.name, 40),
        hot: price(m?.hot),
        ice: price(m?.ice),
        ml: typeof m?.ml === 'number' && m.ml >= 100 && m.ml <= 2000 ? Math.round(m.ml) : null,
      }))
      .filter((m) => m.menu && (m.hot != null || m.ice != null))
    if (!rows.length) return json({ error: '가격(500~30,000원)을 하나 이상 입력해 주세요.' }, 400)

    const ip = await ipHash(request)
    if ((await recentCount('price_reports', device, ip)) + rows.length > DAILY_LIMIT)
      return json({ error: '오늘 제보할 수 있는 양을 넘었어요. 내일 다시 시도해 주세요.' }, 429)

    await db('price_reports', {
      method: 'POST',
      prefer: 'return=minimal',
      body: JSON.stringify(rows.map((r) => ({ ...r, cafe_key: cafeKey, cafe_name: cafeName, device, ip_hash: ip }))),
    })
    return json({ ok: true, saved: rows.length })
  } catch (e) {
    return fail(e)
  }
}
