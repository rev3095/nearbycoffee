import type { Cafe, CafeView, Category, LatLng, MenuItem, Review, Temp } from './types'

export const won = (n?: number) => (n == null ? '–' : `${n.toLocaleString('ko-KR')}원`)

export function distanceMeters(a: LatLng, b: LatLng): number {
  const R = 6371000
  const toRad = (d: number) => (d * Math.PI) / 180
  const dLat = toRad(b.lat - a.lat)
  const dLng = toRad(b.lng - a.lng)
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) ** 2
  return 2 * R * Math.asin(Math.sqrt(h))
}

export const formatDistance = (m: number) => (m < 1000 ? `${Math.round(m / 10) * 10}m` : `${(m / 1000).toFixed(1)}km`)

/** 선택한 온도의 아메리카노 가격. 그 온도 가격이 없으면 다른 온도 가격으로 대신한다. */
export const isAmericano = (m: MenuItem) => m.name.replace(/\s+/g, '').includes('아메리카노')

/** 선택한 온도의 컵 용량(ml) */
export const menuMl = (m: MenuItem, temp: Temp): number | undefined => (temp === 'hot' ? (m.mlHot ?? m.ml) : m.ml)

export const menuPrice = (m: MenuItem, temp: Temp): number | undefined => m[temp] ?? m[temp === 'hot' ? 'ice' : 'hot']

/** 100ml 당 가격 (용량 대비 가성비) */
export const per100ml = (price?: number, ml?: number): number | undefined =>
  price != null && ml ? Math.round((price / ml) * 100) : undefined

export function americanoPrice(menus: MenuItem[], temp: Temp): number | undefined {
  const item = menus.find((m) => m.name.replace(/\s+/g, '').includes('아메리카노'))
  if (!item) return undefined
  return item[temp] ?? item[temp === 'hot' ? 'ice' : 'hot']
}

export interface PriceOverride {
  menus: MenuItem[]
  updatedAt: string
}

/** 내가 등록한 가격·리뷰를 원본 카페 정보 위에 덮어쓴다. */
export function applyUserData(
  cafe: Cafe,
  override: PriceOverride | undefined,
  userReviews: Review[] | undefined,
): Cafe {
  let next = cafe
  if (override) next = { ...next, menus: override.menus, priceSource: 'user' }
  if (userReviews?.length) {
    next = { ...next, reviews: [...userReviews, ...next.reviews] }
    // 외부(구글) 평점이 없는 가게는 내 리뷰 평균을 평점으로 쓴다.
    if (next.ratingSource !== 'google' && next.ratingSource !== 'sample') {
      const avg = userReviews.reduce((s, x) => s + x.rating, 0) / userReviews.length
      next = { ...next, rating: avg, ratingCount: userReviews.length, ratingSource: 'user' }
    }
  }
  return next
}

export function toView(cafe: Cafe, temp: Temp, origin: LatLng): CafeView {
  const main = cafe.menus.find(isAmericano)
  return {
    ...cafe,
    americano: americanoPrice(cafe.menus, temp),
    ml: main ? menuMl(main, temp) : undefined,
    distance: distanceMeters(origin, cafe),
  }
}

export interface GroupStats {
  count: number
  priced: number
  min?: CafeView
  avg?: number
}

function groupStats(list: CafeView[]): GroupStats {
  const priced = list.filter((c) => c.americano != null)
  if (!priced.length) return { count: list.length, priced: 0 }
  const min = priced.reduce((a, b) => (b.americano! < a.americano! ? b : a))
  const avg = Math.round(priced.reduce((s, c) => s + c.americano!, 0) / priced.length / 10) * 10
  return { count: list.length, priced: priced.length, min, avg }
}

export interface Analysis {
  all: GroupStats
  franchise: GroupStats
  local: GroupStats
  max?: number
}

export function analyze(list: CafeView[]): Analysis {
  const by = (c: Category) => list.filter((x) => x.category === c)
  const prices = list.flatMap((c) => (c.americano != null ? [c.americano] : []))
  return {
    all: groupStats(list),
    franchise: groupStats(by('franchise')),
    local: groupStats(by('local')),
    max: prices.length ? Math.max(...prices) : undefined,
  }
}

export type SortKey = 'price' | 'value' | 'rating' | 'distance'

export function sortCafes(list: CafeView[], key: SortKey): CafeView[] {
  const big = Number.MAX_SAFE_INTEGER
  const cmp: Record<SortKey, (a: CafeView, b: CafeView) => number> = {
    price: (a, b) => (a.americano ?? big) - (b.americano ?? big) || a.distance - b.distance,
    value: (a, b) => (per100ml(a.americano, a.ml) ?? big) - (per100ml(b.americano, b.ml) ?? big) || a.distance - b.distance,
    rating: (a, b) => (b.rating ?? 0) - (a.rating ?? 0) || (b.ratingCount ?? 0) - (a.ratingCount ?? 0),
    distance: (a, b) => a.distance - b.distance,
  }
  return [...list].sort(cmp[key])
}
