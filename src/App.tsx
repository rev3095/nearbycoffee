import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import BrandRanking from './components/BrandRanking'
import CafeDetail from './components/CafeDetail'
import CafeList, { type Filter } from './components/CafeList'
import DiscountPanel from './components/DiscountPanel'
import { SheetHandle, type SheetLevel } from './components/MobileSheet'
import Summary from './components/Summary'
import type { LocalBenefits } from './data/benefits'
import { DEMO_CENTER, SAMPLE_CAFES } from './data/sampleCafes'
import { analyze, applyUserData, distanceMeters, sortCafes, toView, type PriceOverride, type SortKey } from './lib/cafe'
import { applyDiscounts, type Discount } from './lib/discount'
import { GOOGLE_MAPS_API_KEY, NAVER_MAP_CLIENT_ID, NAVER_SEARCH_ENABLED } from './lib/loaders'
import { centroid, googleNearby, googleReviews, googleText, naverAreaName, naverItemToCafe, naverSearch } from './lib/search'
import type { LocalHit } from './lib/menu'
import { useStored } from './lib/store'
import { applyEstimate, fetchEstimate, type Estimate } from './lib/estimate'
import { fetchSharedPrices, fetchSharedReviews, isShareable, mergeShared, submitPrices, submitReview, type SharedCafe } from './lib/shared'
import type { Cafe, LatLng, MenuItem, Provider, Review, Temp } from './lib/types'
import DemoMap from './maps/DemoMap'
import GoogleMap from './maps/GoogleMap'
import NaverMap from './maps/NaverMap'

const PROVIDERS: { key: Provider; label: string; enabled: boolean; hint: string }[] = [
  { key: 'naver', label: '네이버', enabled: Boolean(NAVER_MAP_CLIENT_ID), hint: '.env.local 에 네이버 지도 Client ID 가 필요해요' },
  { key: 'google', label: '구글', enabled: Boolean(GOOGLE_MAPS_API_KEY), hint: '.env.local 에 구글 지도 API 키가 필요해요' },
  { key: 'demo', label: '데모', enabled: true, hint: '샘플 데이터로 둘러보기' },
]

// 메뉴 찾기는 탭을 열 때만 내려받는다 (첫 화면 용량에 포함되지 않음)
const MenuFinder = lazy(() => import('./components/MenuFinder'))

const DEFAULT_AREA = '연남동'

/** 지도 종류 전환은 만드는 사람만 쓴다: 개발 서버이거나 주소에 ?dev 가 있을 때만 보인다 */
const SHOW_PROVIDER_SWITCH = import.meta.env.DEV || new URLSearchParams(location.search).has('dev')
/** 실시간 추적 중 마지막 검색 지점에서 이만큼 벗어나면 주변 카페를 다시 찾는다 */
const RESEARCH_DISTANCE_M = 400

interface Status {
  kind: 'loading' | 'error' | 'info'
  text: string
}

export default function App() {
  const [provider, setProvider] = useState<Provider>(() =>
    // ?demo 로 열면 키가 있어도 샘플 동네를 보여 준다
    new URLSearchParams(location.search).has('demo') ? 'demo' : PROVIDERS.find((p) => p.enabled)!.key,
  )
  const [rawCafes, setRawCafes] = useState<Cafe[]>([])
  const [center, setCenter] = useState<LatLng>(DEMO_CENTER)
  const [origin, setOrigin] = useState<LatLng>(DEMO_CENTER)
  const [status, setStatus] = useState<Status | null>(null)
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [filter, setFilter] = useState<Filter>('all')
  const [sort, setSort] = useState<SortKey>('price')
  const [temp, setTemp] = useState<Temp>('ice')
  const [query, setQuery] = useState('')
  const [moved, setMoved] = useState(false)
  const [me, setMe] = useState<LatLng | null>(null)
  const [tracking, setTracking] = useState(false)

  const [prices, updatePrices] = useStored<Record<string, PriceOverride>>('wdc:prices', {})
  const [userReviews, updateUserReviews] = useStored<Record<string, Review[]>>('wdc:reviews', {})
  const [discounts, updateDiscounts] = useStored<Discount[]>('wdc:discounts', [])
  const [localBenefits, updateLocalBenefits] = useStored<Record<string, LocalBenefits>>('wdc:benefits', {})
  // 첫 방문에는 기본 동네를 보여 주면서 내 위치로 볼지 한 번 묻는다
  const [askedLocation, setAskedLocation] = useStored<boolean>('wdc:asked-location', false)
  const [tab, setTab] = useState<'near' | 'menu' | 'brands' | 'discounts'>(() => {
    // ?tab=menu 처럼 주소로 바로 열 수 있다
    const t = new URLSearchParams(location.search).get('tab')
    return t === 'brands' || t === 'discounts' || t === 'menu' ? t : 'near'
  })
  // 지금 보고 있는 동네 이름 (메뉴 찾기의 동네 검색 기준)
  const [area, setArea] = useState(DEFAULT_AREA)
  // 구글 리뷰는 정책상 저장하지 않고, 이번 방문 동안만 메모리에 둔다.
  const [googleReviewCache, setGoogleReviewCache] = useState<Record<string, Review[]>>({})
  const [reviewsLoading, setReviewsLoading] = useState(false)

  const viewCenter = useRef<LatLng>(DEMO_CENTER)
  const requestSeq = useRef(0)

  /** 검색 실행 공통 처리: 로딩 표시, 늦게 도착한 이전 응답 무시, 결과 위치로 이동 */
  const run = useCallback(async (label: string, job: () => Promise<Cafe[]>, at?: LatLng) => {
    const seq = ++requestSeq.current
    setStatus({ kind: 'loading', text: label })
    try {
      const cafes = await job()
      if (seq !== requestSeq.current) return
      setRawCafes(cafes)
      setSelectedId(null)
      const target = at ?? centroid(cafes)
      if (target) {
        setCenter(target)
        setOrigin(target)
      }
      setMoved(false)
      setStatus(cafes.length ? null : { kind: 'info', text: '이 주변에서 커피숍을 찾지 못했어요.' })
    } catch (e) {
      if (seq !== requestSeq.current) return
      setStatus({ kind: 'error', text: e instanceof Error ? e.message : '검색 중 문제가 생겼어요.' })
    }
  }, [])

  const showSamples = useCallback((text: string) => {
    requestSeq.current++
    setRawCafes(SAMPLE_CAFES)
    setSelectedId(null)
    setCenter(DEMO_CENTER)
    setOrigin(DEMO_CENTER)
    setMoved(false)
    setStatus({ kind: 'info', text })
  }, [])

  useEffect(() => {
    if (provider === 'demo') {
      showSamples('데모 모드: 가상의 가게와 가격이에요. API 키를 넣으면 실제 지도로 바뀝니다.')
    } else if (provider === 'naver') {
      if (NAVER_SEARCH_ENABLED) void run(`${DEFAULT_AREA} 커피숍을 찾는 중…`, () => naverSearch(DEFAULT_AREA))
      else showSamples('네이버 검색 API 키가 없어 샘플 가게를 표시해요. (지도는 실제 네이버 지도)')
    } else {
      void run('주변 커피숍을 찾는 중…', () => googleNearby(DEMO_CENTER), DEMO_CENTER)
    }
  }, [provider, run, showSamples])

  // 구글 모드에서 가게를 고르면 그때 리뷰를 가져온다.
  useEffect(() => {
    if (!selectedId?.startsWith('g:') || googleReviewCache[selectedId]) return
    let dead = false
    setReviewsLoading(true)
    googleReviews(selectedId)
      .then((list) => !dead && setGoogleReviewCache((prev) => ({ ...prev, [selectedId]: list })))
      .catch(() => !dead && setGoogleReviewCache((prev) => ({ ...prev, [selectedId]: [] })))
      .finally(() => !dead && setReviewsLoading(false))
    return () => {
      dead = true
    }
  }, [selectedId, googleReviewCache])

  /* ── 공유 DB: 여러 사람이 제보한 가격·리뷰 ──
     DB 가 연결돼 있으면 리뷰는 서버에만 저장하고(중복 방지), 가격은 내 화면엔 바로 반영 + 서버에도 제보한다. */
  const [shared, setShared] = useState<Record<string, SharedCafe>>({})
  const [sharedEnabled, setSharedEnabled] = useState(false)
  const [sharedReviews, setSharedReviews] = useState<Record<string, Review[]>>({})

  const refreshShared = useCallback(async (ids: string[]) => {
    const list = ids.filter(isShareable)
    if (!list.length) return
    try {
      const r = await fetchSharedPrices(list)
      setSharedEnabled(r.enabled)
      setShared((prev) => ({ ...prev, ...r.cafes }))
    } catch {
      /* 공유 DB 가 잠시 안 되면 브랜드 참고가·내 가격만으로 동작 */
    }
  }, [])

  useEffect(() => {
    void refreshShared(rawCafes.map((c) => c.id))
  }, [rawCafes, refreshShared])

  const loadSharedReviews = useCallback(async (id: string) => {
    const r = await fetchSharedReviews(id).catch(() => ({ enabled: false, reviews: [] as Review[] }))
    if (r.enabled) setSharedReviews((prev) => ({ ...prev, [id]: r.reviews }))
  }, [])

  useEffect(() => {
    if (selectedId && sharedEnabled && isShareable(selectedId)) void loadSharedReviews(selectedId)
  }, [selectedId, sharedEnabled, loadSharedReviews])

  /* ── 블로그 추정가: 가격을 모르는 가게의 빈칸을 임시로 채운다 ──
     가까운 가게 30곳은 미리(5개씩 천천히), 그 밖의 가게는 상세를 열 때 가져온다. */
  const [estimates, setEstimates] = useState<Record<string, Estimate | null>>({})
  const estimateAsked = useRef(new Set<string>())

  const loadEstimates = useCallback(async (list: Cafe[]) => {
    const todo = list.filter((c) => isShareable(c.id) && !estimateAsked.current.has(c.id))
    for (let i = 0; i < todo.length; i += 5) {
      const batch = todo.slice(i, i + 5)
      batch.forEach((c) => estimateAsked.current.add(c.id))
      const got = await Promise.all(batch.map((c) => fetchEstimate(c).catch(() => null)))
      setEstimates((prev) => {
        const next = { ...prev }
        batch.forEach((c, j) => (next[c.id] = got[j]))
        return next
      })
      if (i + 5 < todo.length) await new Promise((r) => setTimeout(r, 700))
    }
  }, [])

  useEffect(() => {
    const unknown = rawCafes
      .filter((c) => c.priceSource === 'none' && !shared[c.id]?.menus.length && !prices[c.id])
      .sort((a, b) => distanceMeters(origin, a) - distanceMeters(origin, b))
      .slice(0, 30)
    void loadEstimates(unknown)
  }, [rawCafes, shared, prices, origin, loadEstimates])

  useEffect(() => {
    const c = selectedId ? rawCafes.find((x) => x.id === selectedId) : undefined
    if (c && c.priceSource === 'none') void loadEstimates([c])
  }, [selectedId, rawCafes, loadEstimates])

  const views = useMemo(
    () =>
      rawCafes.map((c) => {
        const withGoogle = googleReviewCache[c.id] ? { ...c, reviews: googleReviewCache[c.id] } : c
        // 우선순위: 내가 등록 > 공유 제보 > 브랜드 참고가
        // 우선순위: 내가 등록 > 공유 제보 > 브랜드 참고가 > 블로그 추정가
        const withShared = applyEstimate(mergeShared(withGoogle, shared[c.id]), estimates[c.id])
        const withSharedReviews = sharedReviews[c.id] ? { ...withShared, reviews: [...sharedReviews[c.id], ...withShared.reviews] } : withShared
        // 추적 중이면 거리는 '지금 내 위치' 기준
        const view = toView(applyUserData(withSharedReviews, prices[c.id], userReviews[c.id]), temp, me ?? origin)
        // 내 할인수단이 있으면 지도·목록·분석 모두 체감가 기준으로 본다
        if (view.americano == null) return view
        const applied = applyDiscounts(view.americano, view.brandId, discounts)
        return applied.saved > 0 ? { ...view, americano: applied.price, listPrice: view.americano } : view
      }),
    [rawCafes, googleReviewCache, shared, estimates, sharedReviews, prices, userReviews, temp, origin, me, discounts],
  )
  const activeDiscounts = discounts.filter((d) => d.active).length
  const nearbyByBrand = useMemo(() => {
    const count: Record<string, number> = {}
    for (const c of views) if (c.brandId) count[c.brandId] = (count[c.brandId] ?? 0) + 1
    return count
  }, [views])
  // 모바일 바텀시트 단계 (데스크톱에서는 무시됨). 가게를 고르면 반쯤 올라온다.
  const [sheet, setSheet] = useState<SheetLevel>(() => (tab === 'near' ? 'peek' : 'half'))
  const selectCafe = useCallback((id: string) => {
    setTab('near')
    setSelectedId(id)
    setSheet((s) => (s === 'peek' ? 'half' : s))
  }, [])
  // 메뉴 찾기에서 고른 지역으로 지도·목록까지 옮긴다
  const pickArea = (a: string) => {
    if (provider !== 'naver' || !NAVER_SEARCH_ENABLED) return
    setArea(a)
    void run(`${a} 커피숍을 찾는 중…`, () => naverSearch(a))
  }
  // 메뉴 찾기의 동네 카페 결과를 지도에 올리고 상세를 연다
  const openLocalHit = (h: LocalHit) => {
    const cafe = naverItemToCafe(h.name, h.mapx, h.mapy, h.address)
    setRawCafes((prev) => (prev.some((c) => c.id === cafe.id) ? prev : [...prev, cafe]))
    setCenter({ lat: cafe.lat, lng: cafe.lng })
    selectCafe(cafe.id)
  }
  // 탭을 바꾸면 내용이 보이도록 시트를 올린다
  const openTab = (t: typeof tab) => {
    setTab(t)
    setSheet((s) => (s === 'peek' ? 'half' : s))
  }
  const analysis = useMemo(() => analyze(views), [views])
  const cheapestId = analysis.all.min?.id
  const listed = useMemo(
    () => sortCafes(filter === 'all' ? views : views.filter((c) => c.category === filter), sort),
    [views, filter, sort],
  )
  const counts = { all: views.length, franchise: analysis.franchise.count, local: analysis.local.count }
  const selected = views.find((c) => c.id === selectedId) ?? null

  // ?cafe=<id> 로 특정 가게를 바로 연다 (목록이 처음 채워질 때 한 번만)
  const linkedCafe = useRef(new URLSearchParams(location.search).get('cafe'))
  useEffect(() => {
    const id = linkedCafe.current
    if (!id || !rawCafes.some((c) => c.id === id)) return
    linkedCafe.current = null
    setSelectedId(id)
  }, [rawCafes])

  const onSearch = (e: FormEvent) => {
    e.preventDefault()
    const q = query.trim()
    if (!q) return
    if (provider === 'google') void run(`"${q}" 커피숍을 찾는 중…`, () => googleText(q))
    else if (provider === 'naver' && NAVER_SEARCH_ENABLED) {
      setArea(q)
      void run(`"${q}" 커피숍을 찾는 중…`, () => naverSearch(q))
    }
    else setStatus({ kind: 'info', text: '동네 검색은 네이버 검색 API 키 또는 구글 지도 API 키를 연결하면 쓸 수 있어요.' })
  }

  const searchAt = async (pos: LatLng) => {
    if (provider === 'google') return run('이 위치 주변을 찾는 중…', () => googleNearby(pos), pos)
    if (provider === 'naver' && NAVER_SEARCH_ENABLED) {
      const area = await naverAreaName(pos)
      if (!area) return setStatus({ kind: 'error', text: '이 위치의 동네 이름을 알 수 없어요. 검색창에 동네 이름을 입력해 주세요.' })
      // "마포구 연남동" → 동 이름만 메뉴 검색 기준으로
      setArea(area.split(' ').pop() ?? area)
      return run(`${area} 커피숍을 찾는 중…`, () => naverSearch(area), pos)
    }
    setCenter(pos)
  }

  /* ── 실시간 위치 추적 ──
     watchPosition 으로 위치가 바뀔 때마다 지도가 따라가고,
     마지막 검색 지점에서 RESEARCH_DISTANCE_M 이상 벗어나면 주변 카페를 다시 찾는다. */
  const searchAtRef = useRef(searchAt)
  searchAtRef.current = searchAt
  const watchId = useRef<number | null>(null)
  const lastSearchAt = useRef<LatLng | null>(null)

  const stopTracking = useCallback(() => {
    if (watchId.current != null) navigator.geolocation.clearWatch(watchId.current)
    watchId.current = null
    lastSearchAt.current = null
    setTracking(false)
    setMe(null)
  }, [])

  const startTracking = () => {
    if (provider === 'demo') return setStatus({ kind: 'info', text: '데모 모드에서는 샘플 동네만 볼 수 있어요.' })
    if (!navigator.geolocation) return setStatus({ kind: 'error', text: '이 브라우저는 위치 기능을 지원하지 않아요.' })
    setTracking(true)
    setStatus({ kind: 'loading', text: '내 위치를 확인하는 중…' })
    watchId.current = navigator.geolocation.watchPosition(
      (p) => {
        const pos = { lat: p.coords.latitude, lng: p.coords.longitude }
        setMe(pos)
        setCenter(pos)
        const last = lastSearchAt.current
        if (!last || distanceMeters(last, pos) > RESEARCH_DISTANCE_M) {
          lastSearchAt.current = pos
          void searchAtRef.current(pos)
        }
      },
      (err) => {
        stopTracking()
        setStatus({
          kind: 'error',
          text:
            err.code === err.PERMISSION_DENIED
              ? '위치 권한이 없어요. 브라우저에서 위치 사용을 허용해 주세요.'
              : '현재 위치를 가져오지 못했어요. 잠시 후 다시 시도해 주세요.',
        })
      },
      { enableHighAccuracy: true, maximumAge: 5000, timeout: 15000 },
    )
  }

  // 지도 종류를 바꾸거나 화면을 떠나면 추적 종료
  useEffect(() => stopTracking, [provider, stopTracking])

  // 마지막으로 검색한 지점에서 지도가 300m 넘게 벗어났을 때만 "다시 찾기"를 권한다
  const searchedAt = useRef(origin)
  useEffect(() => {
    searchedAt.current = origin
  }, [origin])
  const onMove = useCallback((c: LatLng) => {
    viewCenter.current = c
    setMoved(distanceMeters(c, searchedAt.current) > 300)
  }, [])
  const onMapError = useCallback((text: string) => setStatus({ kind: 'error', text }), [])

  const canResearch = moved && !tracking && (provider === 'google' || (provider === 'naver' && NAVER_SEARCH_ENABLED))
  const MapView = provider === 'naver' ? NaverMap : provider === 'google' ? GoogleMap : DemoMap

  const savePrices = (id: string, menus: MenuItem[]) => {
    // 내 화면엔 즉시 반영하고, 공유 DB 가 있으면 다른 사람에게도 보이도록 제보
    updatePrices((prev) => ({ ...prev, [id]: { menus, updatedAt: new Date().toISOString() } }))
    const cafe = rawCafes.find((c) => c.id === id)
    if (!sharedEnabled || !cafe || !isShareable(id)) return
    submitPrices(id, cafe.name, menus)
      .then(() => {
        setStatus({ kind: 'info', text: '가격을 공유했어요. 고마워요!' })
        return refreshShared([id])
      })
      .catch((e: Error) => setStatus({ kind: 'error', text: e.message }))
  }
  const resetPrices = (id: string) =>
    updatePrices((prev) => {
      const next = { ...prev }
      delete next[id]
      return next
    })
  const addReview = (id: string, review: Review) => {
    // 공유 DB 가 있으면 서버에만 저장 (내 브라우저에도 넣으면 두 번 보임)
    if (!sharedEnabled || !isShareable(id)) {
      updateUserReviews((prev) => ({ ...prev, [id]: [review, ...(prev[id] ?? [])] }))
      return
    }
    submitReview(id, review)
      .then(() => Promise.all([loadSharedReviews(id), refreshShared([id])]))
      .catch((e: Error) => setStatus({ kind: 'error', text: e.message }))
  }

  return (
    <div className={`app sheet-${sheet}`}>
      <header className="topbar" data-chunk="header">
        <div className="brand" data-chunk="brand">
          <span className="brand__cup" aria-hidden="true">
            <i />
            <i />
          </span>
          <div>
            <h1 data-text="title">우리동네커피</h1>
            <p data-text="tagline">전직 카페 사장과 알바가 만든 동네 커피 지도</p>
          </div>
        </div>

        <form className="search" onSubmit={onSearch} role="search" data-chunk="search">
          <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="동네 이름 (예: 연남동, 성수동)" aria-label="동네 검색" />
          <button type="submit" className="btn">
            찾기
          </button>
          <button
            type="button"
            className={tracking ? 'btn btn--live' : 'btn btn--ghost'}
            aria-pressed={tracking}
            onClick={tracking ? stopTracking : startTracking}
            title={tracking ? '실시간 위치 추적 끄기' : '내 위치를 따라 지도가 실시간으로 이동해요'}
          >
            {tracking ? '실시간 추적 중' : '내 위치'}
          </button>
        </form>

        <div className="toggles" data-chunk="toggles">
          <div className="seg" role="group" aria-label="온도">
            {(['ice', 'hot'] as Temp[]).map((t) => (
              <button key={t} type="button" aria-pressed={temp === t} onClick={() => setTemp(t)}>
                {t === 'ice' ? 'ICE' : 'HOT'}
              </button>
            ))}
          </div>
          {SHOW_PROVIDER_SWITCH && (
          <div className="seg" role="group" aria-label="지도 종류">
            {PROVIDERS.map((p) => (
              <button
                key={p.key}
                type="button"
                aria-pressed={provider === p.key}
                disabled={!p.enabled}
                title={p.enabled ? `${p.label} 지도` : p.hint}
                onClick={() => setProvider(p.key)}
              >
                {p.label}
              </button>
            ))}
          </div>
          )}
        </div>
      </header>

      <main className="layout">
        <div className="map-wrap" data-chunk="map">
          <MapView
            key={provider}
            center={center}
            me={me}
            cafes={views}
            selectedId={selectedId}
            cheapestId={cheapestId}
            onSelect={selectCafe}
            onMove={onMove}
            onError={onMapError}
          />
          {status && (
            <div className={`toast toast--${status.kind}`} role="status">
              {status.text}
            </div>
          )}
          {!askedLocation && !tracking && provider !== 'demo' && (
            <div className="locate-hint" role="dialog" aria-label="내 위치로 보기">
              <span>지금은 {DEFAULT_AREA}을 보여 드리고 있어요.</span>
              <button
                type="button"
                className="btn"
                onClick={() => {
                  setAskedLocation(() => true)
                  startTracking()
                }}
              >
                내 주변 보기
              </button>
              <button type="button" className="link" onClick={() => setAskedLocation(() => true)}>
                괜찮아요
              </button>
            </div>
          )}
          {canResearch && askedLocation && (
            <button type="button" className="btn research" onClick={() => void searchAt(viewCenter.current)}>
              이 위치에서 다시 찾기
            </button>
          )}
          <div className="legend" data-chunk="legend">
            <span>
              <i className="dot dot--tier-low" /> 저가
            </span>
            <span>
              <i className="dot dot--tier-mid" /> 중저가
            </span>
            <span>
              <i className="dot dot--tier-high" /> 고가
            </span>
            <span>
              <i className="dot dot--unknown" /> 가격 미등록
            </span>
          </div>
        </div>

        <aside className="side" data-chunk="sheet">
          <SheetHandle level={sheet} onChange={setSheet} />
          <div className="viewtabs" role="tablist" aria-label="보기" data-chunk="viewtabs">
            <button type="button" role="tab" aria-selected={tab === 'near'} onClick={() => openTab('near')}>
              내 동네
            </button>
            <button type="button" role="tab" aria-selected={tab === 'menu'} onClick={() => openTab('menu')}>
              메뉴 찾기
            </button>
            <button type="button" role="tab" aria-selected={tab === 'brands'} onClick={() => openTab('brands')}>
              브랜드 비교
            </button>
            <button type="button" role="tab" aria-selected={tab === 'discounts'} onClick={() => openTab('discounts')}>
              내 할인{activeDiscounts > 0 && <small>{activeDiscounts}</small>}
            </button>
          </div>
          {tab === 'menu' ? (
            <Suspense fallback={<p className="menuf__fallback">메뉴 찾기를 여는 중…</p>}>
              <MenuFinder
                area={area}
                origin={me ?? origin}
                cafes={views}
                liveSearch={provider === 'naver' && NAVER_SEARCH_ENABLED}
                onSelectCafe={selectCafe}
                onOpenLocal={openLocalHit}
                onPickArea={pickArea}
                onActive={() => setSheet((s) => (s === 'peek' ? 'half' : s))}
              />
            </Suspense>
          ) : tab === 'brands' ? (
            <BrandRanking temp={temp} discounts={discounts} nearby={nearbyByBrand} onOpenDiscounts={() => setTab('discounts')} />
          ) : tab === 'discounts' ? (
            <DiscountPanel discounts={discounts} onChange={updateDiscounts} />
          ) : selected ? (
            <CafeDetail
              key={selected.id}
              cafe={selected}
              temp={temp}
              discounts={discounts}
              localBenefits={localBenefits[selected.id] ?? {}}
              onToggleLocalBenefit={(k) =>
                updateLocalBenefits((prev) => ({ ...prev, [selected.id]: { ...prev[selected.id], [k]: !prev[selected.id]?.[k] } }))
              }
              onOpenDiscounts={() => setTab('discounts')}
              reviewsLoading={reviewsLoading && selected.id.startsWith('g:')}
              onBack={() => setSelectedId(null)}
              onSavePrices={(menus) => savePrices(selected.id, menus)}
              onResetPrices={() => resetPrices(selected.id)}
              onAddReview={(rv) => addReview(selected.id, rv)}
              shareEnabled={sharedEnabled}
            />
          ) : (
            <>
              <Summary analysis={analysis} cafes={views} temp={temp} selectedId={selectedId} onSelect={setSelectedId} />
              <CafeList
                cafes={listed}
                counts={counts}
                filter={filter}
                sort={sort}
                cheapestId={cheapestId}
                onFilter={setFilter}
                onSort={setSort}
                onSelect={setSelectedId}
              />
            </>
          )}
        </aside>
      </main>
    </div>
  )
}
