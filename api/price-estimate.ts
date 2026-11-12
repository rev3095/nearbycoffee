// 블로그 추정가: 가게 이름으로 네이버 블로그를 찾아 요약문의 "아메리카노 4,500원" 같은 부분을 뽑는다.
//   GET /api/price-estimate?name=…&area=…
//   → { price?, count, latest?, samples:[{price,date,url,title}] }
// 확정 가격이 아니므로 화면에는 '블로그 추정가 · 기준일 · 근거 글'로 표시한다.
import { fail, hub, json } from './_naver.js'

interface BlogItem {
  title: string
  link: string
  description: string
  postdate: string
}

const clean = (s: string) =>
  s
    .replace(/<[^>]+>/g, '')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&')

const normalize = (s: string) => s.toLowerCase().replace(/\s+/g, '')

// "아메리카노 4,500원", "아메리카노(HOT) 4.5", "아메리카노: 4500원", "아이스 아메리카노 5,000"
const PRICE_RE = /아메리카노[^0-9가-힣]{0,6}(?:\(?[a-zA-Z가-힣]{0,6}\)?\s?)?[:\-]?\s*([1-9][,.]?\d{3}|[1-9]\.\d)\s*(?:원|천원)?/g

function pricesIn(text: string): number[] {
  const out: number[] = []
  for (const m of text.matchAll(PRICE_RE)) {
    const raw = m[1]
    // "4.5" 처럼 천 원 단위 소수 표기
    const p = /^\d\.\d$/.test(raw) ? Math.round(Number(raw) * 1000) : Number(raw.replace(/[,.]/g, ''))
    if (p >= 1000 && p <= 9000 && p % 100 === 0) out.push(p)
  }
  return out
}

const MAX_AGE_DAYS = 730

export async function GET(request: Request): Promise<Response> {
  const params = new URL(request.url).searchParams
  const name = (params.get('name') ?? '').trim().slice(0, 40)
  const area = (params.get('area') ?? '').trim().slice(0, 20)
  if (!name) return json({ error: 'name 이 필요합니다.' }, 400)

  // 관련 글 판별: 가게 이름의 단어가 모두 들어 있어야 (지점명 끝 "점"은 떼고)
  const tokens = name
    .split(/\s+/)
    .map((t) => normalize(t).replace(/(직영)?점$/, ''))
    .filter((t) => t.length >= 2)

  try {
    const [byRelevance, byDate] = await Promise.all([
      hub<{ items?: BlogItem[] }>('/search/v1/blog', { query: `${area} ${name} 아메리카노`.trim(), display: '30', sort: 'sim' }),
      hub<{ items?: BlogItem[] }>('/search/v1/blog', { query: `${name} 아메리카노 가격`, display: '30', sort: 'date' }),
    ])

    const since = Date.now() - MAX_AGE_DAYS * 86400_000
    const seen = new Set<string>()
    const samples: { price: number; date: string; url: string; title: string }[] = []
    for (const it of [...(byDate.items ?? []), ...(byRelevance.items ?? [])]) {
      if (seen.has(it.link)) continue
      seen.add(it.link)
      const title = clean(it.title)
      const text = `${title} ${clean(it.description)}`
      const flat = normalize(text)
      if (!tokens.every((t) => flat.includes(t))) continue
      const date = /^\d{8}$/.test(it.postdate) ? `${it.postdate.slice(0, 4)}-${it.postdate.slice(4, 6)}-${it.postdate.slice(6, 8)}` : ''
      if (date && Date.parse(date) < since) continue
      const found = pricesIn(text)
      // 한 글에 여러 값이 있으면(HOT/ICE, 메뉴 나열) 가장 작은 값 = 기본 아메리카노로 본다
      if (found.length) samples.push({ price: Math.min(...found), date, url: it.link, title })
    }

    samples.sort((a, b) => b.date.localeCompare(a.date))
    // 최근 글에 더 무게: 최근 5개의 중앙값
    const recent = samples.slice(0, 5).map((s) => s.price).sort((a, b) => a - b)
    const price = recent.length ? recent[Math.floor((recent.length - 1) / 2)] : undefined

    return json(
      { name, price, count: samples.length, latest: samples[0]?.date, samples: samples.slice(0, 3) },
      200,
      'public, s-maxage=86400, stale-while-revalidate=604800',
    )
  } catch (e) {
    return fail(e)
  }
}
