import { useEffect, useState } from 'react'
import type { CafeView } from '../lib/types'

interface Post {
  title: string
  summary: string
  url: string
  source: string
  date?: string
}

interface Data {
  blogTotal: number
  cafeTotal: number
  blogs: Post[]
  cafes: Post[]
  photos: { thumb: string; url: string; title: string }[]
}

type Tab = 'blogs' | 'cafes'

/** 주소에서 동네 이름(○○동 / ○○로) 하나를 뽑아 검색 정확도를 높인다 */
function areaOf(address?: string): string {
  const m = address?.match(/\S+(동|가)(?=\s|$)/) ?? address?.match(/\S+구(?=\s)/)
  return m?.[0] ?? ''
}

export default function NaverReviews({ cafe }: { cafe: CafeView }) {
  const [data, setData] = useState<Data | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [tab, setTab] = useState<Tab>('blogs')

  useEffect(() => {
    let dead = false
    const params = new URLSearchParams({ name: cafe.name, area: areaOf(cafe.address) })
    fetch(`/api/cafe-reviews?${params}`)
      .then(async (res) => {
        const body = await res.json().catch(() => ({}))
        if (!res.ok) throw new Error(body.error ?? '후기를 불러오지 못했어요.')
        if (!dead) setData(body as Data)
      })
      .catch((e: Error) => !dead && setError(e.message))
    return () => {
      dead = true
    }
  }, [cafe.name, cafe.address])

  const posts = data?.[tab] ?? []

  return (
    <div className="card detail__block nreview" data-chunk="naver-reviews">
      <div className="detail__block-head">
        <h3>네이버 후기·사진</h3>
        {!data && !error && <small>불러오는 중…</small>}
      </div>

      {error && <p className="detail__note">{error}</p>}

      {data && (
        <>
          {data.photos.length > 0 && (
            <div className="nreview__photos">
              {data.photos.map((p) => (
                <a key={p.thumb} href={p.url} target="_blank" rel="noreferrer" title={p.title}>
                  <img src={p.thumb} alt={p.title} loading="lazy" referrerPolicy="no-referrer" />
                </a>
              ))}
            </div>
          )}

          <div className="seg nreview__tabs" role="tablist" aria-label="후기 종류">
            <button type="button" role="tab" aria-selected={tab === 'blogs'} aria-pressed={tab === 'blogs'} onClick={() => setTab('blogs')}>
              블로그 {data.blogs.length}
            </button>
            <button type="button" role="tab" aria-selected={tab === 'cafes'} aria-pressed={tab === 'cafes'} onClick={() => setTab('cafes')}>
              카페 글 {data.cafes.length}
            </button>
          </div>

          {posts.length === 0 && <p className="detail__note">이 가게 이름이 들어간 후기를 찾지 못했어요.</p>}
          <ul className="nreview__list">
            {posts.map((p) => (
              <li key={p.url}>
                <a href={p.url} target="_blank" rel="noreferrer">
                  {p.title}
                </a>
                <p>{p.summary}</p>
                <span>
                  {p.source}
                  {p.date ? ` · ${p.date}` : ''}
                </span>
              </li>
            ))}
          </ul>
          <p className="detail__note">네이버 검색 결과 기준 · 제목을 누르면 원문으로 이동해요.</p>
        </>
      )}
    </div>
  )
}
