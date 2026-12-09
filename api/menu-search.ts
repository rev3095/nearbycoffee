// 먹고 싶은 메뉴로 동네 카페 찾기: "연남동 + 말차" → 그 키워드로 네이버에 잡히는 카페·디저트 가게
//   GET /api/menu-search?area=…&q=…
//   → { area, q, items:[{ name, category, address, mapx, mapy, mentions, blog? }] }
// 결과는 DB 에 쌓지 않고 CDN 에 잠깐(6시간)만 캐시한다 (네이버 API 약관: 임시 보관만 허용).
import { fail, hub, json } from './_naver.js'

interface LocalItem {
  title: string
  category: string
  address: string
  roadAddress: string
  mapx: string
  mapy: string
}
interface BlogItem {
  title: string
  link: string
  description: string
}

const clean = (s: string) => s.replace(/<[^>]+>/g, '').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;/g, "'")
const normalize = (s: string) => s.toLowerCase().replace(/\s+/g, '')

/** 카페·디저트 계열만 (음식점·술집 제외) */
const GENERIC = /^(카페|커피|cafe|coffee|로스터스|베이커리|디저트|.{1,6}점)$/i
const CAFE_CATEGORY = /카페|커피|디저트|베이커리|제과|케이크|도넛|와플|아이스크림|빙수|찻집|전통차|브런치/

export async function GET(request: Request): Promise<Response> {
  const params = new URL(request.url).searchParams
  const area = (params.get('area') ?? '').trim().slice(0, 20)
  const q = (params.get('q') ?? '').trim().slice(0, 20)
  if (!area || !q) return json({ error: 'area 와 q 가 필요합니다.' }, 400)

  try {
    const local = (query: string, sort: string) =>
      hub<{ items?: LocalItem[] }>('/search/v1/local', { query, display: '5', sort }).catch(() => ({ items: [] as LocalItem[] }))
    const [a, b, c, d, blog] = await Promise.all([
      local(`${area} ${q}`, 'random'),
      local(`${area} ${q}`, 'comment'),
      local(`${area} ${q} 카페`, 'random'),
      local(`${area} ${q} 카페`, 'comment'),
      hub<{ items?: BlogItem[] }>('/search/v1/blog', { query: `${area} ${q} 카페`, display: '50', sort: 'sim' }).catch(() => ({
        items: [] as BlogItem[],
      })),
    ])

    const posts = (blog.items ?? []).map((p) => ({ text: normalize(clean(`${p.title} ${p.description}`)), link: p.link, title: clean(p.title) }))
    const seen = new Set<string>()
    const items = [a, b, c, d]
      .flatMap((r) => r.items ?? [])
      .filter((it) => CAFE_CATEGORY.test(it.category))
      .filter((it) => {
        // 같은 가게가 좌표만 조금 달리 두 번 잡히는 경우가 있어 이름으로 묶는다
        const key = normalize(clean(it.title))
        if (seen.has(key)) return false
        seen.add(key)
        return true
      })
      .map((it) => {
        const name = clean(it.title)
                // '카페', '커피', '○○점' 같은 흔한 말은 빼고 남은 고유 이름으로 센다 ("카페 세온" → "세온")
        const core = normalize(
          name
            .split(/\s+/)
            .filter((t) => !GENERIC.test(t))
            .join(''),
        )
        const hits = core.length >= 2 ? posts.filter((p) => p.text.includes(core)) : []
        return {
          name,
          category: it.category.split('>').pop() ?? it.category,
          address: it.roadAddress || it.address,
          mapx: it.mapx,
          mapy: it.mapy,
          mentions: hits.length,
          blog: hits[0] ? { title: hits[0].title, url: hits[0].link } : undefined,
        }
      })
      .sort((x, y) => y.mentions - x.mentions)

    return json({ area, q, items }, 200, 'public, s-maxage=21600, stale-while-revalidate=86400')
  } catch (e) {
    return fail(e)
  }
}
