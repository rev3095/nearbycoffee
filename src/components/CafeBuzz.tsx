import { useEffect, useState } from 'react'

interface Post {
  title: string
  summary: string
  url: string
  author: string
  date: string
}
interface Photo {
  title: string
  url: string
  thumbnail: string
}
interface Buzz {
  query: string
  blogs: Post[]
  cafes: Post[]
  images: Photo[]
}

type Tab = 'blogs' | 'cafes'

/** 주소에서 "마포구" 같은 구 이름만 뽑아 검색어를 좁힌다 */
const areaOf = (address?: string) => address?.match(/([가-힣]+[구군])(?:\s|$)/)?.[1] ?? ''

/** 네이버 블로그·카페 후기와 사진 (서버 api/cafe-buzz.ts 가 가게 이름이 들어간 글만 추려 준다) */
export default function CafeBuzz({ name, address }: { name: string; address?: string }) {
  const [buzz, setBuzz] = useState<Buzz | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [tab, setTab] = useState<Tab>('blogs')

  useEffect(() => {
    let dead = false
    const params = new URLSearchParams({ name, area: areaOf(address) })
    fetch(`/api/cafe-buzz?${params}`)
      .then(async (res) => {
        const data = (await res.json().catch(() => ({}))) as Buzz & { error?: string }
        if (!res.ok) throw new Error(data.error ?? `후기를 불러오지 못했어요 (${res.status})`)
        if (!dead) setBuzz(data)
      })
      .catch((e: Error) => !dead && setError(e.message))
    return () => {
      dead = true
    }
  }, [name, address])

  const posts = buzz?.[tab] ?? []

  return (
    <div className="card detail__block buzz" data-chunk="naver-reviews">
      <div className="detail__block-head">
        <h3>네이버 후기 · 사진</h3>
        {!buzz && !error && <small>불러오는 중…</small>}
      </div>

      {error && <p className="detail__note">{error}</p>}

      {buzz && (
        <>
          {buzz.images.length > 0 && (
            <ul className="buzz__photos">
              {buzz.images.map((p) => (
                <li key={p.url}>
                  <a href={p.url} target="_blank" rel="noreferrer" title={p.title}>
                    <img src={p.thumbnail} alt={p.title} loading="lazy" referrerPolicy="no-referrer" />
                  </a>
                </li>
              ))}
            </ul>
          )}

          <div className="chips" role="tablist" aria-label="후기 종류">
            <button type="button" role="tab" className="chip" aria-selected={tab === 'blogs'} onClick={() => setTab('blogs')}>
              블로그 <small>{buzz.blogs.length}</small>
            </button>
            <button type="button" role="tab" className="chip" aria-selected={tab === 'cafes'} onClick={() => setTab('cafes')}>
              카페 글 <small>{buzz.cafes.length}</small>
            </button>
          </div>

          {posts.length === 0 && <p className="detail__note">이 가게 이름이 들어간 글을 찾지 못했어요.</p>}
          <ul className="buzz__posts" role="tabpanel">
            {posts.map((p) => (
              <li key={p.url}>
                <a href={p.url} target="_blank" rel="noreferrer">
                  {p.title}
                </a>
                <p>{p.summary}</p>
                <span>
                  {p.author}
                  {p.date ? ` · ${p.date}` : ''}
                </span>
              </li>
            ))}
          </ul>
          <p className="detail__note">네이버 검색 “{buzz.query}” 결과예요. 글과 사진의 권리는 각 작성자에게 있어요.</p>
        </>
      )}
    </div>
  )
}
