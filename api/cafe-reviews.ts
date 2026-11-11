// 가게별 네이버 후기 모음: 블로그 후기 / 카페 글 / 사진
// 네이버 검색 API(블로그·카페글·이미지)를 가게 이름으로 조회해 정리한다. 원문 링크로만 연결하고 내용은 요약만 보여 준다.
import { fail, hub, json } from './_naver.js'

interface BlogItem {
  title: string
  link: string
  description: string
  bloggername: string
  postdate: string
}
interface CafeItem {
  title: string
  link: string
  description: string
  cafename: string
}
interface ImageItem {
  title: string
  link: string
  thumbnail: string
}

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
const ymd = (s: string) => (/^\d{8}$/.test(s) ? `${s.slice(0, 4)}-${s.slice(4, 6)}-${s.slice(6, 8)}` : undefined)

export async function GET(request: Request): Promise<Response> {
  const params = new URL(request.url).searchParams
  const name = (params.get('name') ?? '').trim().slice(0, 40)
  const area = (params.get('area') ?? '').trim().slice(0, 20)
  if (!name) return json({ error: 'name 이 필요합니다.' }, 400)

  // 관련 글 판별: 이름의 모든 단어가 들어 있어야 한다. 지점명은 끝의 "점"을 떼고 비교.
  // "컴포즈커피 홍대연남동점" → ["컴포즈커피", "홍대연남동"] — 같은 브랜드 다른 지점 글을 걸러 낸다.
  const tokens = name
    .split(/\s+/)
    .map((t) => normalize(t).replace(/(직영)?점$/, ''))
    .filter((t) => t.length >= 2)
  const relevant = (...texts: string[]) => {
    const text = normalize(texts.join(' '))
    return tokens.every((t) => text.includes(t))
  }
  const query = area ? `${area} ${name}` : name

  try {
    const [blog, cafe, image] = await Promise.all([
      hub<{ total: number; items?: BlogItem[] }>('/search/v1/blog', { query: `${query} 후기`, display: '20', sort: 'sim' }),
      hub<{ total: number; items?: CafeItem[] }>('/search/v1/cafearticle', { query: `${query} 후기`, display: '20', sort: 'sim' }),
      hub<{ items?: ImageItem[] }>('/search/v1/image', { query, display: '20', sort: 'sim', filter: 'medium' }),
    ])

    const blogs = (blog.items ?? [])
      .map((it) => ({
        title: clean(it.title),
        summary: clean(it.description),
        url: it.link,
        source: it.bloggername,
        date: ymd(it.postdate),
      }))
      .filter((it) => relevant(it.title, it.summary))
      .slice(0, 5)

    const cafes = (cafe.items ?? [])
      .map((it) => ({ title: clean(it.title), summary: clean(it.description), url: it.link, source: it.cafename }))
      .filter((it) => relevant(it.title, it.summary))
      .slice(0, 5)

    const photos = (image.items ?? [])
      .filter((it) => it.thumbnail?.startsWith('https://') && relevant(clean(it.title)))
      .map((it) => ({ thumb: it.thumbnail, url: it.link, title: clean(it.title) }))
      .slice(0, 8)

    return json(
      { name, blogTotal: blog.total, cafeTotal: cafe.total, blogs, cafes, photos },
      200,
      'public, s-maxage=3600, stale-while-revalidate=86400',
    )
  } catch (e) {
    return fail(e)
  }
}
