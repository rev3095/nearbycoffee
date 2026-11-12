import { formatDistance, per100ml, won, type SortKey } from '../lib/cafe'
import type { CafeView, Category } from '../lib/types'

export type Filter = 'all' | Category

interface Props {
  cafes: CafeView[]
  counts: Record<Filter, number>
  filter: Filter
  sort: SortKey
  cheapestId?: string
  onFilter: (f: Filter) => void
  onSort: (s: SortKey) => void
  onSelect: (id: string) => void
}

const FILTERS: { key: Filter; label: string }[] = [
  { key: 'all', label: '전체' },
  { key: 'franchise', label: '프랜차이즈' },
  { key: 'local', label: '로컬 커피숍' },
]

const SORTS: { key: SortKey; label: string }[] = [
  { key: 'price', label: '가격 낮은순' },
  { key: 'value', label: '용량 대비 싼순' },
  { key: 'rating', label: '평점 높은순' },
  { key: 'distance', label: '가까운순' },
]

export function Rating({ cafe }: { cafe: Pick<CafeView, 'rating' | 'ratingCount' | 'ratingSource'> }) {
  if (cafe.rating == null) return <span className="rating rating--none">평점 없음</span>
  const source = { google: 'Google', user: '내 리뷰', shared: '동네 리뷰', sample: '샘플' }[cafe.ratingSource ?? 'sample']
  return (
    <span className="rating">
      <b>★ {cafe.rating.toFixed(1)}</b>
      <small>
        ({(cafe.ratingCount ?? 0).toLocaleString('ko-KR')}) · {source}
      </small>
    </span>
  )
}

export default function CafeList({ cafes, counts, filter, sort, cheapestId, onFilter, onSort, onSelect }: Props) {
  return (
    <section className="list" aria-label="커피숍 목록" data-chunk="cafe-list">
      <div className="list__controls">
        <div className="chips" role="tablist" aria-label="분류">
          {FILTERS.map((f) => (
            <button
              key={f.key}
              type="button"
              role="tab"
              aria-selected={filter === f.key}
              className={`chip chip--${f.key}`}
              onClick={() => onFilter(f.key)}
            >
              {f.label} <small>{counts[f.key]}</small>
            </button>
          ))}
        </div>
        <select className="select" value={sort} onChange={(e) => onSort(e.target.value as SortKey)} aria-label="정렬">
          {SORTS.map((s) => (
            <option key={s.key} value={s.key}>
              {s.label}
            </option>
          ))}
        </select>
      </div>

      {cafes.length === 0 && <p className="list__empty">이 분류에 해당하는 가게가 없어요.</p>}

      <ul className="list__items">
        {cafes.map((c) => (
          <li key={c.id}>
            <button
              type="button"
              className={`cafe card${c.id === cheapestId ? ' is-cheapest' : ''}`}
              onClick={() => onSelect(c.id)}
              data-chunk="cafe-card"
            >
              <span className="cafe__main">
                <span className="cafe__name">
                  <i className={`dot dot--${c.category}`} />
                  {c.name}
                </span>
                <span className="cafe__sub">
                  <Rating cafe={c} />
                  <span className="cafe__dist">{formatDistance(c.distance)}</span>
                </span>
              </span>
              <span className="cafe__price">
                {c.americano != null ? (
                  <>
                    {c.id === cheapestId && <em>최저가</em>}
                    {c.listPrice != null && <s>{won(c.listPrice)}</s>}
                    <strong>{won(c.americano)}</strong>
                    {c.ml != null && (
                      <small className="cafe__ml">
                        {c.ml}ml · 100ml당 {per100ml(c.americano, c.ml)}원
                      </small>
                    )}
                    {c.priceSource === 'brand' && <small>브랜드 참고가</small>}
                    {c.priceSource === 'user' && <small>내가 등록</small>}
                    {c.priceSource === 'shared' && <small>제보 {c.sharedReports ?? ''}건</small>}
                    {c.priceSource === 'estimate' && <small>블로그 추정</small>}
                    {c.priceSource === 'sample' && <small>샘플</small>}
                  </>
                ) : (
                  <span className="cafe__noprice">가격 등록하기</span>
                )}
              </span>
            </button>
          </li>
        ))}
      </ul>
    </section>
  )
}
