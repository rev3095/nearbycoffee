// 가게 한 곳에 대한 네이버 후기·사진 모음: 블로그 / 카페 글 / 이미지 검색
// 지도 API 는 후기를 주지 않으므로 검색 API 결과 중 가게 이름이 실제로 들어 있는 글만 추린다.
// CDN 캐시 30분.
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

const normalize = (s: string) => s.toLowerCase().replace(/[\s·.,()\-_&]/g, '')

const onlyHttps = (url: string) => (/^https:\/\//.test(url) ? url : '')

export async function GET(request: Request): Promise<Response> {
  const params = new URL(request.url).searchParams
  const name = (params.get('name') ?? '').trim().slice(0, 40)
  const area = (params.get('area') ?? '').trim().slice(0, 20)
  if (!name) return json({ error: 'name 이 필요합니다.' }, 400)

  const query = area && !name.includes(area) ? `${area} ${name}` : name
  // "스타벅스 연남점" → 글에 "스타벅스" 와 "연남" 이 모두 있어야 그 가게 글로 본다
  const tokens = name
    .split(/\s+/)
    .map((t) => normalize(t.replace(/점$/, '')))
    .filter((t) => t.length >= 2)
  const mentions = (text: string) => {
    const n = normalize(text)
    return tokens.length > 0 && tokens.every((t) => n.includes(t))
  }

  try {
    const [blog, cafe, image] = await Promise.all([
      hub<{ items?: BlogItem[] }>('/search/v1/blog', { query, display: '20', sort: 'sim' }),
      hub<{ items?: CafeItem[] }>('/search/v1/cafearticle', { query, display: '20', sort: 'sim' }),
      hub<{ items?: ImageItem[] }>('/search/v1/image', { query, display: '40', sort: 'sim' }),
    ])

    const blogs = (blog.items ?? [])
      .map((it) => ({
        title: clean(it.title),
        summary: clean(it.description),
        url: onlyHttps(it.link),
        author: clean(it.bloggername),
        date: /^\d{8}$/.test(it.postdate) ? `${it.postdate.slice(0, 4)}-${it.postdate.slice(4, 6)}-${it.postdate.slice(6)}` : '',
      }))
      .filter((it) => it.url && mentions(`${it.title} ${it.summary}`))
      .slice(0, 6)

    const cafes = (cafe.items ?? [])
      .map((it) => ({ title: clean(it.title), summary: clean(it.description), url: onlyHttps(it.link), author: clean(it.cafename), date: '' }))
      .filter((it) => it.url && mentions(`${it.title} ${it.summary}`))
      .slice(0, 6)

    const images = (image.items ?? [])
      .map((it) => ({ title: clean(it.title), url: onlyHttps(it.link), thumbnail: onlyHttps(it.thumbnail) }))
      // 사진 제목은 짧아서 지점명까지 들어가는 경우가 드물다 → 가게 이름 첫 단어만 확인
      .filter((it) => it.url && it.thumbnail && tokens.length > 0 && normalize(it.title).includes(tokens[0]))
      .slice(0, 9)

    return json(
      { query, fetchedAt: new Date().toISOString(), blogs, cafes, images },
      200,
      'public, s-maxage=1800, stale-while-revalidate=86400',
    )
  } catch (e) {
    return fail(e)
  }
}
