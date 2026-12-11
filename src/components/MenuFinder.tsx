import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { distanceMeters, formatDistance, won } from '../lib/cafe'
import { brandById } from '../data/franchises'
import {
  CATEGORIES,
  CAT_LABEL,
  KEYWORDS,
  REGIONS,
  TRENDING,
  coreKeyword,
  expandQuery,
  loadCatalog,
  loadNewMenus,
  searchCatalog,
  searchLocal,
  type CatalogMenu,
  type LocalHit,
  type MenuCat,
  type NewMenu,
} from '../lib/menu'
import { useStored } from '../lib/store'
import type { CafeView, LatLng } from '../lib/types'
import '../menu.css'

type Sort = 'near' | 'price' | 'name'

interface Props {
  /** 지금 보고 있는 동네 이름 (동네 검색 기준) */
  area: string
  origin: LatLng
  cafes: CafeView[]
  /** 네이버 검색을 쓸 수 있는지 (데모 모드면 false) */
  liveSearch: boolean
  onSelectCafe: (id: string) => void
  onOpenLocal: (hit: LocalHit) => void
  onPickArea: (area: string) => void
  /** 검색·입력을 시작했을 때 (모바일 시트를 올리는 데 쓴다) */
  onActive?: () => void
}

const ago = (iso: string) => {
  const d = Math.round((Date.now() - Date.parse(iso)) / 86400_000)
  return d <= 0 ? '오늘' : d < 30 ? `${d}일 전` : new Date(iso).toLocaleDateString('ko-KR')
}

/** 신메뉴 기사 제목에서 맛 키워드 하나 뽑기 (바로 검색으로 이어지게) */
const keywordIn = (title: string) => KEYWORDS.find((k) => k.words.some((w) => title.includes(w)))?.key

export default function MenuFinder({ area, origin, cafes, liveSearch, onSelectCafe, onOpenLocal, onPickArea, onActive }: Props) {
  const [input, setInput] = useState('')
  const [q, setQ] = useState('')
  const [cat, setCat] = useState<MenuCat | 'all'>('all')
  const [sort, setSort] = useState<Sort>('near')
  const [onlyFav, setOnlyFav] = useState(false)
  const [onlyNew, setOnlyNew] = useState(false)
  const [showRegions, setShowRegions] = useState(false)
  const [limit, setLimit] = useState(12)

  const [favKeywords, updateFavKeywords] = useStored<string[]>('wdc:fav-keywords', [])
  const [favMenus, updateFavMenus] = useStored<string[]>('wdc:fav-menus', [])

  const [catalog, setCatalog] = useState<CatalogMenu[] | null>(null)
  const [catalogNote, setCatalogNote] = useState('')
  const [news, setNews] = useState<NewMenu[] | null>(null)
  const [local, setLocal] = useState<{ key: string; hits: LocalHit[] | null; error?: string }>({ key: '', hits: null })

  useEffect(() => {
    loadCatalog()
      .then((c) => {
        setCatalog(c.menus)
        {
          const loose = Object.entries(c.meta)
            .filter(([, m]) => m.status !== 'official')
            .map(([id]) => brandById(id)?.name ?? id)
          setCatalogNote(`${c.asOf} 확인 · ${c.note}${loose.length ? ` ${loose.join('·')}는 공식 메뉴 일부만 확인했어요.` : ''}`)
        }
      })
      .catch(() => setCatalog([]))
    if (liveSearch) void loadNewMenus().then(setNews)
    else setNews([])
  }, [liveSearch])

  // 동네 카페 검색: 검색어가 정해졌을 때만 (입력 중에는 부르지 않는다)
  const localKey = q && liveSearch ? `${area}|${coreKeyword(q)}` : ''
  useEffect(() => {
    if (!localKey) return
    let dead = false
    setLocal({ key: localKey, hits: null })
    searchLocal(area, coreKeyword(q))
      .then((hits) => !dead && setLocal({ key: localKey, hits }))
      .catch((e: Error) => !dead && setLocal({ key: localKey, hits: [], error: e.message }))
    return () => {
      dead = true
    }
  }, [localKey, area, q])

  // 브랜드별 가장 가까운 지점
  const nearest = useMemo(() => {
    const m = new Map<string, { cafe: CafeView; count: number }>()
    for (const c of cafes) {
      if (!c.brandId) continue
      const cur = m.get(c.brandId)
      if (!cur) m.set(c.brandId, { cafe: c, count: 1 })
      else m.set(c.brandId, { cafe: c.distance < cur.cafe.distance ? c : cur.cafe, count: cur.count + 1 })
    }
    return m
  }, [cafes])

  const newCount = useMemo(() => catalog?.filter((m) => m.isNew).length ?? 0, [catalog])

  const results = useMemo(() => {
    if (!catalog) return []
    let list = searchCatalog(catalog, q, cat)
    if (onlyFav) list = list.filter((m) => favMenus.includes(m.id))
    if (onlyNew) list = list.filter((m) => m.isNew)
    const far = Number.MAX_SAFE_INTEGER
    const dist = (m: CatalogMenu) => nearest.get(m.brandId)?.cafe.distance ?? far
    const by: Record<Sort, (a: CatalogMenu, b: CatalogMenu) => number> = {
      near: (a, b) => dist(a) - dist(b) || a.name.localeCompare(b.name, 'ko'),
      price: (a, b) => (a.price ?? far) - (b.price ?? far) || dist(a) - dist(b),
      name: (a, b) => a.name.localeCompare(b.name, 'ko'),
    }
    return [...list].sort(by[sort])
  }, [catalog, q, cat, onlyFav, onlyNew, favMenus, nearest, sort])

  const search = (text: string) => {
    const t = text.trim()
    setInput(t)
    setQ(t)
    setLimit(12)
    setOnlyFav(false)
    onActive?.()
  }
  const onSubmit = (e: FormEvent) => {
    e.preventDefault()
    search(input)
  }
  const toggle = (list: string[], v: string) => (list.includes(v) ? list.filter((x) => x !== v) : [v, ...list])
  const keywordSaved = q !== '' && favKeywords.includes(q)
  const localHits = local.key === localKey ? local.hits : null
  const chips = [...favKeywords, ...TRENDING.filter((t) => !favKeywords.includes(t))]

  return (
    <section className="menuf" aria-label="메뉴 찾기" data-chunk="menu-finder">
      <div className="card menuf__hero">
        <h2>오늘 뭐 마실까?</h2>
        <form className="menuf__search" onSubmit={onSubmit} role="search">
          <input
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="말차라떼, 딸기, 소금빵…"
            aria-label="먹고 싶은 메뉴 검색"
            onFocus={() => onActive?.()}
            enterKeyHint="search"
          />
          {input && (
            <button type="button" className="menuf__clear" onClick={() => search('')} aria-label="검색어 지우기">
              ×
            </button>
          )}
          <button type="submit" className="btn">
            찾기
          </button>
        </form>

        <div className="menuf__chips" aria-label="추천 키워드">
          {chips.map((k) => (
            <button key={k} type="button" className="chip menuf__kw" aria-selected={q === k} onClick={() => search(q === k ? '' : k)}>
              {favKeywords.includes(k) && <span aria-label="찜한 키워드">♥ </span>}
              {k}
            </button>
          ))}
        </div>

        <div className="menuf__where">
          <button type="button" className="link" onClick={() => setShowRegions((v) => !v)} aria-expanded={showRegions}>
            📍 {area} 기준 {showRegions ? '▴' : '▾'}
          </button>
          {q && (
            <button type="button" className="link" onClick={() => updateFavKeywords((p) => toggle(p, q))}>
              {keywordSaved ? '♥ 내 취향에서 빼기' : `♡ "${q}" 내 취향에 담기`}
            </button>
          )}
        </div>

        {showRegions && (
          <div className="menuf__regions">
            <p className="detail__note">상단 “내 위치”를 누르면 전국 어디서든 지금 있는 동네 기준으로 바뀌어요.</p>
            {REGIONS.map((r) => (
              <div key={r.group}>
                <h4>{r.group}</h4>
                <div className="menuf__chips">
                  {r.areas.map((a) => (
                    <button
                      key={a}
                      type="button"
                      className="chip"
                      aria-selected={a === area}
                      disabled={!liveSearch}
                      onClick={() => {
                        onPickArea(a)
                        setShowRegions(false)
                      }}
                    >
                      {a.replace(/^(서울|용인) /, '')}
                    </button>
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="menuf__bar">
        <div className="menuf__cats" role="tablist" aria-label="메뉴 종류">
          {CATEGORIES.map((c) => (
            <button key={c.key} type="button" role="tab" className="chip" aria-selected={cat === c.key} onClick={() => setCat(c.key)}>
              {c.label}
            </button>
          ))}
        </div>
        <div className="menuf__sort">
          <button type="button" className="chip" aria-selected={onlyNew} onClick={() => setOnlyNew((v) => !v)}>
            신상 {newCount || ''}
          </button>
          <button type="button" className="chip" aria-selected={onlyFav} onClick={() => setOnlyFav((v) => !v)}>
            ♥ 찜 {favMenus.length || ''}
          </button>
          <select className="select" value={sort} onChange={(e) => setSort(e.target.value as Sort)} aria-label="정렬">
            <option value="near">가까운순</option>
            <option value="price">가격 낮은순</option>
            <option value="name">이름순</option>
          </select>
        </div>
      </div>

      {/* 검색 전: 신메뉴 소식 */}
      {!q && !onlyFav && !onlyNew && cat === 'all' && (
        <div className="card menuf__block">
          <h3>따끈한 신메뉴</h3>
          {news === null && <p className="detail__note">불러오는 중…</p>}
          {news?.length === 0 && <p className="detail__note">최근 신메뉴 소식을 찾지 못했어요.</p>}
          <ul className="menuf__news">
            {news?.slice(0, 8).map((n) => {
              const k = keywordIn(n.title)
              return (
                <li key={n.url}>
                  <a href={n.url} target="_blank" rel="noreferrer">
                    <b>{n.brand}</b> {n.title}
                  </a>
                  <span>
                    {ago(n.date)}
                    {k && (
                      <button type="button" className="chip menuf__mini" onClick={() => search(k)}>
                        {k} 찾기
                      </button>
                    )}
                  </span>
                </li>
              )
            })}
          </ul>
          {news && news.length > 0 && <p className="detail__note">네이버 뉴스 기준 자동 수집 · 자세한 내용은 기사에서 확인하세요.</p>}
        </div>
      )}

      {/* 동네 카페 (키워드 검색) */}
      {q && (
        <div className="card menuf__block">
          <h3>
            {area}에서 “{coreKeyword(q)}” <small>동네 카페</small>
          </h3>
          {!liveSearch && <p className="detail__note">데모 모드에서는 동네 검색을 쓸 수 없어요.</p>}
          {liveSearch && localHits === null && <p className="detail__note">동네 카페를 찾는 중…</p>}
          {local.error && <p className="detail__note">{local.error}</p>}
          {liveSearch && localHits?.length === 0 && !local.error && (
            <p className="detail__note">이 동네에서는 못 찾았어요. 위에서 지역을 바꾸거나 다른 낱말로 찾아 보세요.</p>
          )}
          <ul className="menuf__list">
            {localHits?.slice(0, 10).map((h) => {
              const deg = (v: string) => (Math.abs(Number(v)) > 1000 ? Number(v) / 1e7 : Number(v))
              const d = distanceMeters(origin, { lat: deg(h.mapy), lng: deg(h.mapx) })
              return (
                <li key={`${h.name}|${h.mapx}`}>
                  <button type="button" className="menuf__row" onClick={() => onOpenLocal(h)}>
                    <span className="menuf__main">
                      <b>{h.name}</b>
                      <small>
                        {h.category}
                        {h.mentions > 0 && ` · 블로그 ${h.mentions}건 언급`}
                      </small>
                    </span>
                    <span className="menuf__side">
                      <b>{formatDistance(d)}</b>
                      <small>지도에서 보기 →</small>
                    </span>
                  </button>
                </li>
              )
            })}
          </ul>
        </div>
      )}

      {/* 브랜드 메뉴 */}
      <div className="card menuf__block">
        <h3>
          {q ? `“${q}” 프랜차이즈 메뉴` : onlyFav ? '내가 찜한 메뉴' : onlyNew ? '공식 신메뉴' : '프랜차이즈 메뉴'} <small>{results.length}개</small>
        </h3>
        {catalog === null && <p className="detail__note">메뉴를 불러오는 중…</p>}
        {catalog && results.length === 0 && (
          <p className="detail__note">
            {onlyFav
              ? '아직 찜한 메뉴가 없어요. 메뉴 옆 ♡ 를 눌러 담아 보세요.'
              : q
                ? `브랜드 메뉴에서는 못 찾았어요${expandQuery(q).length > 1 ? '' : ' (동네 카페 결과를 확인해 보세요)'}.`
                : '이 종류의 메뉴가 없어요.'}
          </p>
        )}
        <ul className="menuf__list">
          {results.slice(0, limit).map((m) => {
            const near = nearest.get(m.brandId)
            const fav = favMenus.includes(m.id)
            return (
              <li key={m.id} className="menuf__item">
                <button
                  type="button"
                  className="menuf__row"
                  disabled={!near}
                  onClick={() => near && onSelectCafe(near.cafe.id)}
                  title={near ? `${near.cafe.name} 보기` : '이 동네에는 지점이 없어요'}
                >
                  <span className="menuf__main">
                    <b>
                      {m.isNew && <em className="menuf__new">NEW</em>}
                      {m.name}
                    </b>
                    <small>
                      {m.brand} · {CAT_LABEL[m.cat]}
                      {m.unverified && <em className="menuf__unverified"> · 미확인</em>}
                    </small>
                  </span>
                  <span className="menuf__side">
                    <b className={m.price ? 'menuf__price' : 'menuf__noprice'}>{m.price ? won(m.price) : '매장 확인'}</b>
                    <small>{near ? `${formatDistance(near.cafe.distance)} · 근처 ${near.count}곳` : '근처에 없음'}</small>
                  </span>
                </button>
                <button
                  type="button"
                  className={fav ? 'menuf__heart is-on' : 'menuf__heart'}
                  aria-pressed={fav}
                  aria-label={fav ? `${m.name} 찜 해제` : `${m.name} 찜하기`}
                  onClick={() => updateFavMenus((p) => toggle(p, m.id))}
                >
                  {fav ? '♥' : '♡'}
                </button>
              </li>
            )
          })}
        </ul>
        {results.length > limit && (
          <button type="button" className="btn btn--ghost menuf__more" onClick={() => setLimit((n) => n + 20)}>
            더 보기 ({results.length - limit}개)
          </button>
        )}
        {catalogNote && <p className="detail__note">{catalogNote}</p>}
      </div>
    </section>
  )
}
