import { BRANDS, matchBrand } from '../data/franchises'
import { distanceMeters } from './cafe'
import { loadGoogle } from './loaders'
import type { Cafe, LatLng, Review } from './types'

function baseCafe(id: string, name: string, pos: LatLng, address?: string): Cafe {
  const brand = matchBrand(name)
  return {
    id,
    name,
    ...pos,
    address,
    category: brand ? 'franchise' : 'local',
    brandId: brand?.id,
    menus: brand?.menus ?? [],
    priceSource: brand?.menus.length ? 'brand' : 'none',
    reviews: [],
  }
}

/* ───────────── Google Places (New) ───────────── */

const GOOGLE_FIELDS = ['displayName', 'location', 'formattedAddress', 'rating', 'userRatingCount', 'googleMapsURI']

function fromGooglePlace(p: google.maps.places.Place): Cafe | null {
  if (!p.location || !p.displayName) return null
  return {
    ...baseCafe(`g:${p.id}`, p.displayName, { lat: p.location.lat(), lng: p.location.lng() }, p.formattedAddress ?? undefined),
    rating: p.rating ?? undefined,
    ratingCount: p.userRatingCount ?? undefined,
    ratingSource: p.rating != null ? 'google' : undefined,
    link: p.googleMapsURI ?? undefined,
  }
}

const compact = <T,>(list: (T | null)[]) => list.filter((x): x is T => x !== null)

/** 지도 중심 반경 안의 카페 (최대 20곳 — Places API 한 번 호출의 상한) */
export async function googleNearby(center: LatLng, radius = 700): Promise<Cafe[]> {
  await loadGoogle()
  const { places } = await google.maps.places.Place.searchNearby({
    fields: GOOGLE_FIELDS,
    locationRestriction: { center, radius },
    includedPrimaryTypes: ['cafe', 'coffee_shop'],
    maxResultCount: 20,
    language: 'ko',
    region: 'kr',
  })
  return compact(places.map(fromGooglePlace))
}

/** "연남동" 같은 동네 이름으로 카페 검색 */
export async function googleText(query: string): Promise<Cafe[]> {
  await loadGoogle()
  const { places } = await google.maps.places.Place.searchByText({
    textQuery: `${query} 카페`,
    fields: GOOGLE_FIELDS,
    includedType: 'cafe',
    maxResultCount: 20,
    language: 'ko',
    region: 'kr',
  })
  return compact(places.map(fromGooglePlace))
}

/** 가게를 눌렀을 때만 리뷰를 불러온다 (리뷰 필드는 과금 단가가 높아 목록 조회에는 넣지 않음). */
export async function googleReviews(cafeId: string): Promise<Review[]> {
  await loadGoogle()
  const place = new google.maps.places.Place({ id: cafeId.replace(/^g:/, ''), requestedLanguage: 'ko' })
  await place.fetchFields({ fields: ['reviews'] })
  return (place.reviews ?? []).map((rv) => ({
    author: rv.authorAttribution?.displayName ?? 'Google 사용자',
    rating: rv.rating ?? 0,
    text: rv.text ?? '',
    when: rv.relativePublishTimeDescription ?? undefined,
    source: 'google' as const,
  }))
}

/* ───────────── Naver 검색(지역) API ───────────── */

interface NaverLocalItem {
  title: string
  category: string
  address: string
  roadAddress: string
  mapx: string
  mapy: string
}

const stripTags = (s: string) => s.replace(/<[^>]+>/g, '').replace(/&amp;/g, '&')

async function naverLocalOnce(query: string): Promise<Cafe[]> {
  const res = await fetch(`/api/naver-local?query=${encodeURIComponent(query)}&display=5`)
  if (!res.ok) {
    const body = (await res.json().catch(() => ({}))) as { error?: string }
    throw new Error(body.error ?? `네이버 검색 API 오류 (${res.status}) — 검색 API 키를 확인해 주세요.`)
  }
  const data = (await res.json()) as { items?: NaverLocalItem[] }
  return (data.items ?? [])
    .filter((it) => /카페|커피/.test(it.category) || matchBrand(stripTags(it.title)))
    .map((it) => {
      const name = stripTags(it.title)
      // mapx/mapy 는 WGS84 좌표. 기존 API 는 10^7 을 곱한 정수로 주므로 둘 다 처리한다.
      const deg = (v: string) => (Math.abs(Number(v)) > 1000 ? Number(v) / 1e7 : Number(v))
      const pos = { lat: deg(it.mapy), lng: deg(it.mapx) }
      return baseCafe(`n:${name}|${it.mapx}|${it.mapy}`, name, pos, it.roadAddress || it.address)
    })
}

/**
 * 네이버 지역 검색은 한 번에 5곳까지만 돌려주므로,
 * "동네 + 카페/커피/브랜드명" 여러 질의를 모아 중복을 제거한다.
 */
export async function naverSearch(area: string): Promise<Cafe[]> {
  // 브랜드 이름이 없는 일반 검색어를 넉넉히 넣어 동네 개인 카페가 묻히지 않게 한다
  const general = ['카페', '커피', '로스터리', '테이크아웃 커피', '디저트 카페', '에스프레소바', '핸드드립', '개인 카페', '베이커리 카페', '커피숍'].map(
    (w) => `${area} ${w}`,
  )
  const branded = BRANDS.map((b) => `${area} ${b.name}`)
  const found = new Map<string, Cafe>()

  // 초당 호출 제한(10회)을 넘지 않도록 5개씩 끊어 보낸다
  const run = async (queries: string[]) => {
    let failed = 0
    let firstError: unknown
    for (let i = 0; i < queries.length; i += 5) {
      if (i > 0) await new Promise((r) => setTimeout(r, 600))
      const results = await Promise.allSettled(queries.slice(i, i + 5).map(naverLocalOnce))
      for (const x of results) {
        if (x.status === 'fulfilled') for (const c of x.value) found.set(c.id, c)
        else {
          failed += 1
          firstError ??= x.reason
        }
      }
    }
    if (failed === queries.length) throw firstError
  }

  await run(general)
  const anchor = centroid([...found.values()])
  await new Promise((r) => setTimeout(r, 600))
  await run(branded)

  const all = [...found.values()]
  // 브랜드 질의는 옆 동네 지점까지 끌어오므로 동네 중심에서 1.5km 안쪽만 남긴다.
  return anchor ? all.filter((c) => distanceMeters(anchor, c) <= 1500) : all
}

export function centroid(list: LatLng[]): LatLng | null {
  if (!list.length) return null
  const mid = (xs: number[]) => [...xs].sort((a, b) => a - b)[Math.floor(xs.length / 2)]
  return { lat: mid(list.map((c) => c.lat)), lng: mid(list.map((c) => c.lng)) }
}

/** 좌표 → 동 이름 (네이버 지도 SDK 의 geocoder 서브모듈 사용) */
export function naverAreaName(pos: LatLng): Promise<string | null> {
  return new Promise((resolve) => {
    const service = window.naver?.maps?.Service
    if (!service) return resolve(null)
    service.reverseGeocode({ coords: new naver.maps.LatLng(pos.lat, pos.lng), orders: 'admcode' }, (status, response) => {
      if (status !== naver.maps.Service.Status.OK) return resolve(null)
      const region = response?.v2?.results?.[0]?.region
      const name = [region?.area2?.name, region?.area3?.name].filter(Boolean).join(' ')
      resolve(name || null)
    })
  })
}
