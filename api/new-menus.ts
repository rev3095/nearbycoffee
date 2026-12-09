// 카페 신메뉴 소식 모음: 주요 브랜드별 최신 뉴스 제목에서 신메뉴·시즌 출시만 추린다.
//   GET /api/new-menus → { fetchedAt, items:[{ brand, title, url, date }] }
// CDN 1시간 캐시 → 사용자가 많아도 네이버 호출은 시간당 8번.
import { fail, hub, json } from './_naver.js'

interface NewsItem {
  title: string
  originallink: string
  link: string
  pubDate: string
}

const BRANDS: { name: string; query: string; aliases: string[] }[] = [
  { name: '스타벅스', query: '스타벅스', aliases: ['스타벅스'] },
  { name: '투썸플레이스', query: '투썸플레이스', aliases: ['투썸'] },
  { name: '메가MGC커피', query: '메가커피', aliases: ['메가커피', '메가mgc'] },
  { name: '컴포즈커피', query: '컴포즈커피', aliases: ['컴포즈'] },
  { name: '빽다방', query: '빽다방', aliases: ['빽다방'] },
  { name: '이디야커피', query: '이디야', aliases: ['이디야'] },
  { name: '할리스', query: '할리스', aliases: ['할리스'] },
  { name: '폴바셋', query: '폴바셋', aliases: ['폴바셋', '폴 바셋'] },
]

const NEW = /신메뉴|출시|신제품|선보|시즌|한정|론칭/
const NOISE = /적자|흑자|매출|영업이익|주가|특징주|실적|증권|상장|인수|지분|노조|소송|가맹|점주|창업/
const MAX_AGE_DAYS = 45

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

export async function GET(): Promise<Response> {
  try {
    const since = Date.now() - MAX_AGE_DAYS * 86400_000
    const results = await Promise.all(
      BRANDS.map((b) =>
        hub<{ items?: NewsItem[] }>('/search/v1/news', { query: `${b.query} 신메뉴`, display: '20', sort: 'date' }).catch(() => ({
          items: [] as NewsItem[],
        })),
      ),
    )
    const seen = new Set<string>()
    const items = BRANDS.flatMap((b, i) =>
      (results[i].items ?? [])
        .map((it) => ({ brand: b.name, title: clean(it.title), url: it.originallink || it.link, date: new Date(it.pubDate).toISOString() }))
        .filter((it) => {
          const t = normalize(it.title)
          if (!b.aliases.some((a) => t.includes(normalize(a)))) return false
          if (!NEW.test(it.title) || NOISE.test(it.title)) return false
          if (Date.parse(it.date) < since) return false
          const key = t.slice(0, 24)
          if (seen.has(key)) return false
          seen.add(key)
          return true
        })
        .slice(0, 3),
    ).sort((x, y) => y.date.localeCompare(x.date))

    return json({ fetchedAt: new Date().toISOString(), items }, 200, 'public, s-maxage=3600, stale-while-revalidate=86400')
  } catch (e) {
    return fail(e)
  }
}
