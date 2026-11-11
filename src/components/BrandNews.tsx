import { useCallback, useEffect, useState } from 'react'
import type { Brand } from '../data/franchises'
import { fetchBrandNews, timeAgo, type BrandNews as News, type NewsTopic } from '../lib/news'

/** 열려 있는 동안 이 주기로 다시 불러온다 */
const REFRESH_MS = 10 * 60 * 1000

const ICON: Record<NewsTopic['key'], string> = { discount: '%', event: '★', new: 'N', discontinued: '×' }

export default function BrandNews({ brand }: { brand: Brand }) {
  const [news, setNews] = useState<News | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const [tab, setTab] = useState<NewsTopic['key']>('discount')

  const load = useCallback(async () => {
    setLoading(true)
    try {
      setNews(await fetchBrandNews(brand))
      setError(null)
    } catch (e) {
      setError(e instanceof Error ? e.message : '소식을 불러오지 못했어요.')
    } finally {
      setLoading(false)
    }
  }, [brand])

  useEffect(() => {
    void load()
    const timer = setInterval(() => {
      if (document.visibilityState === 'visible') void load()
    }, REFRESH_MS)
    return () => clearInterval(timer)
  }, [load])

  const current = news?.topics.find((t) => t.key === tab)

  return (
    <div className="card detail__block news" data-chunk="brand-news">
      <div className="detail__block-head">
        <h3>{brand.name} 최신 소식</h3>
        <button type="button" className="link" onClick={() => void load()} disabled={loading}>
          {loading ? '불러오는 중…' : '새로고침'}
        </button>
      </div>

      {error && !news && <p className="detail__note">{error}</p>}

      {news && (
        <>
          <div className="news__tabs" role="tablist" aria-label="소식 종류">
            {news.topics.map((t) => (
              <button
                key={t.key}
                type="button"
                role="tab"
                aria-selected={tab === t.key}
                className={`news__tab news__tab--${t.key}`}
                onClick={() => setTab(t.key)}
              >
                <i aria-hidden="true">{ICON[t.key]}</i>
                {t.label}
                <small>{t.items.length}</small>
              </button>
            ))}
          </div>

          {current && current.items.length === 0 && (
            <p className="detail__note">최근 90일 동안 {current.label} 관련 소식이 없어요.</p>
          )}
          <ul className="news__list" role="tabpanel">
            {current?.items.map((it) => (
              <li key={it.url}>
                <a href={it.url} target="_blank" rel="noreferrer">
                  {it.title}
                </a>
                <span>{timeAgo(it.date)}</span>
              </li>
            ))}
          </ul>
          <p className="detail__note">
            네이버 뉴스 기준 자동 수집 · {timeAgo(news.fetchedAt)} 갱신 · 10분마다 새로 불러와요. 정확한 내용은 기사·매장에서
            확인하세요.
          </p>
        </>
      )}
    </div>
  )
}
