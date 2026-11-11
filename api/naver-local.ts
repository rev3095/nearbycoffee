// 지역(가게) 검색 프록시. 시크릿 보호 + CORS 회피용. query / display / sort 세 값만 넘긴다.
// sort: random(정확도순, 기본) | comment(블로그·카페 리뷰 많은 순 — 동네 개인 카페가 잘 잡힌다)
import { fail, hub, json } from './_naver.js'

export async function GET(request: Request): Promise<Response> {
  const incoming = new URL(request.url).searchParams
  const query = (incoming.get('query') ?? '').trim().slice(0, 100)
  if (!query) return json({ error: 'query 가 필요합니다.' }, 400)
  const display = String(Math.min(Math.max(Number(incoming.get('display')) || 5, 1), 5))
  const sort = incoming.get('sort') === 'comment' ? 'comment' : 'random'

  try {
    const data = await hub('/search/v1/local', { query, display, sort })
    return json(data, 200, 'public, s-maxage=3600, stale-while-revalidate=86400')
  } catch (e) {
    return fail(e)
  }
}
