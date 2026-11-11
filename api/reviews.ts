// 공유 리뷰
//   GET  /api/reviews?key=…  → { enabled, reviews: [{author,rating,text,when,mine}] }  (최신 30개)
//   POST /api/reviews  { cafeKey, rating, text, author?, device }
import { json } from './_naver.js'
import { db, dbEnabled, DbError, ipHash, recentCount, validDevice, validKey } from './_db.js'

const DAILY_LIMIT = 10

interface Row {
  author: string
  rating: number
  body: string
  device: string
  created_at: string
}

const fail = (e: unknown) =>
  e instanceof DbError ? json({ error: e.message, enabled: e.status !== 503 }, e.status) : json({ error: '서버 오류가 발생했습니다.' }, 500)

export async function GET(request: Request): Promise<Response> {
  if (!dbEnabled()) return json({ enabled: false, reviews: [] })
  const params = new URL(request.url).searchParams
  const key = params.get('key')
  const device = params.get('device') ?? ''
  if (!validKey(key)) return json({ error: 'key 가 필요합니다.' }, 400)
  try {
    const { data } = await db<Row[]>(
      `cafe_reviews?select=author,rating,body,device,created_at&cafe_key=eq.${encodeURIComponent(key)}&hidden=is.false&order=created_at.desc&limit=30`,
    )
    // 기기 ID 는 응답에 싣지 않고, 내 글인지 여부만 알려 준다
    const reviews = data.map((r) => ({
      author: r.author,
      rating: r.rating,
      text: r.body,
      when: r.created_at,
      mine: validDevice(device) && r.device === device,
    }))
    return json({ enabled: true, reviews })
  } catch (e) {
    return fail(e)
  }
}

export async function POST(request: Request): Promise<Response> {
  if (!dbEnabled()) return json({ enabled: false, error: '공유 DB 가 아직 연결되지 않았습니다.' }, 503)
  try {
    const b = (await request.json().catch(() => ({}))) as Record<string, unknown>
    const text = typeof b.text === 'string' ? b.text.trim().slice(0, 500) : ''
    const author = (typeof b.author === 'string' ? b.author.trim().slice(0, 20) : '') || '익명'
    const rating = Number(b.rating)
    if (!validKey(b.cafeKey) || !validDevice(b.device) || !text || !(rating >= 1 && rating <= 5 && Number.isInteger(rating)))
      return json({ error: '별점(1~5)과 내용을 입력해 주세요.' }, 400)

    const ip = await ipHash(request)
    if ((await recentCount('cafe_reviews', b.device, ip)) >= DAILY_LIMIT)
      return json({ error: '오늘 남길 수 있는 리뷰 수를 넘었어요. 내일 다시 시도해 주세요.' }, 429)

    await db('cafe_reviews', {
      method: 'POST',
      prefer: 'return=minimal',
      body: JSON.stringify({ cafe_key: b.cafeKey, rating, body: text, author, device: b.device, ip_hash: ip }),
    })
    return json({ ok: true })
  } catch (e) {
    return fail(e)
  }
}
