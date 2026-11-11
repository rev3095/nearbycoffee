// 프랜차이즈 브랜드 최신 소식: 할인 / 행사 / 신상품 / 판매 종료
// 브랜드 공식 API 가 없으므로 네이버 뉴스 검색(최신순)을 주제별로 모아 분류한다.
// CDN 캐시 10분 → 사용자가 많아도 네이버 호출은 브랜드당 10분에 4번 수준.
import { fail, hub, json } from './_naver.js'

interface NewsItem {
  title: string
  originallink: string
  link: string
  description: string
  pubDate: string
}

const TOPICS = [
  { key: 'discount', label: '할인', query: '할인', match: /할인|쿠폰|반값|1\+1|특가|무료\s?음료/ },
  { key: 'event', label: '행사', query: '이벤트', match: /이벤트|프로모션|증정|굿즈|행사|기념|콜라보|한정/ },
  { key: 'new', label: '신상품', query: '신메뉴', match: /신메뉴|출시|신제품|선보|시즌|론칭|새로운/ },
  { key: 'discontinued', label: '판매 종료', query: '단종', match: /단종|판매\s?종료|판매\s?중단|사라|철수|중단/ },
] as const

/** 실적·주가 기사는 소비자 소식이 아니므로 제외 */
const NOISE = /적자|흑자|매출|영업이익|순이익|주가|특징주|실적|증권|상장|인수|지분|노조|소송/

const MAX_AGE_DAYS = 90
const PER_TOPIC = 5

const clean = (s: string) =>
  s
    .replace(/<[^>]+>/g, '')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&')
    .trim()

const normalize = (s: string) => s.toLowerCase().replace(/\s+/g, '')

export async function GET(request: Request): Promise<Response> {
  const params = new URL(request.url).searchParams
  const brand = (params.get('brand') ?? '').trim().slice(0, 20)
  if (!brand) return json({ error: 'brand 가 필요합니다.' }, 400)
  // 제목에 이 중 하나가 들어 있어야 해당 브랜드 기사로 본다 (동명이인 기사 제거)
  const aliases = [brand, ...(params.get('aliases') ?? '').split(',')]
    .map((a) => normalize(a.slice(0, 20)))
    .filter(Boolean)
    .slice(0, 6)

  const since = Date.now() - MAX_AGE_DAYS * 86400_000
  const seen = new Set<string>()

  try {
    const results = await Promise.all(
      TOPICS.map((t) =>
        hub<{ items?: NewsItem[] }>('/search/v1/news', { query: `${brand} ${t.query}`, display: '30', sort: 'date' }),
      ),
    )

    const topics = TOPICS.map((t, i) => {
      const items = (results[i].items ?? [])
        .map((it) => ({
          title: clean(it.title),
          summary: clean(it.description),
          url: it.originallink || it.link,
          date: new Date(it.pubDate).toISOString(),
        }))
        .filter((it) => {
          const title = normalize(it.title)
          if (!aliases.some((a) => title.includes(a))) return false
          // 주제 키워드는 제목에 있어야 한다 (본문에만 스치듯 나온 기사 제외)
          if (!t.match.test(it.title) || NOISE.test(it.title)) return false
          if (Date.parse(it.date) < since) return false
          const key = title.slice(0, 40)
          if (seen.has(key)) return false
          seen.add(key)
          return true
        })
        .slice(0, PER_TOPIC)
      return { key: t.key, label: t.label, items }
    })

    return json(
      { brand, fetchedAt: new Date().toISOString(), topics },
      200,
      'public, s-maxage=600, stale-while-revalidate=1800',
    )
  } catch (e) {
    return fail(e)
  }
}
