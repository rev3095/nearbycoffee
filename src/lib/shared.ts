// 공유 DB(서버 api/prices, api/reviews) 클라이언트
import type { MenuItem, Review } from './types'

export interface SharedCafe {
  menus: MenuItem[]
  /** 최근 180일 가격 제보 줄 수 */
  reports: number
  updatedAt: string
  rating?: number
  ratingCount?: number
}

/** 로그인 없이 도배를 막기 위한 이 브라우저의 무작위 ID (개인정보 아님) */
export function deviceId(): string {
  const KEY = 'wdc:device'
  try {
    let id = localStorage.getItem(KEY)
    if (!id) {
      id = crypto.randomUUID()
      localStorage.setItem(KEY, id)
    }
    return id
  } catch {
    return 'no-storage-device'
  }
}

/** 데모용 가상 가게(s:)는 공유하지 않는다 */
export const isShareable = (cafeId: string) => !cafeId.startsWith('s:')

export async function fetchSharedPrices(keys: string[]): Promise<{ enabled: boolean; cafes: Record<string, SharedCafe> }> {
  const list = keys.filter(isShareable)
  const out: Record<string, SharedCafe> = {}
  let enabled = true
  // 가게 ID 에 쉼표가 들어갈 수 있어 줄바꿈으로 구분, URL 길이 때문에 40곳씩 나눠 요청
  for (let i = 0; i < list.length; i += 40) {
    const res = await fetch(`/api/prices?keys=${encodeURIComponent(list.slice(i, i + 40).join('\n'))}`)
    const body = (await res.json().catch(() => ({}))) as { enabled?: boolean; cafes?: Record<string, SharedCafe> }
    if (body.enabled === false) return { enabled: false, cafes: {} }
    if (!res.ok) enabled = enabled && res.status !== 503
    Object.assign(out, body.cafes ?? {})
  }
  return { enabled, cafes: out }
}

async function post(path: string, payload: unknown): Promise<void> {
  const res = await fetch(path, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(payload) })
  if (!res.ok) {
    const body = (await res.json().catch(() => ({}))) as { error?: string }
    throw new Error(body.error ?? `저장하지 못했어요 (${res.status})`)
  }
}

export const submitPrices = (cafeKey: string, cafeName: string, menus: MenuItem[]) =>
  post('/api/prices', {
    cafeKey,
    cafeName,
    device: deviceId(),
    menus: menus.map((m) => ({ name: m.name, hot: m.hot, ice: m.ice, ml: m.ml })),
  })

export async function fetchSharedReviews(cafeKey: string): Promise<{ enabled: boolean; reviews: Review[] }> {
  const res = await fetch(`/api/reviews?${new URLSearchParams({ key: cafeKey, device: deviceId() })}`)
  const body = (await res.json().catch(() => ({}))) as {
    enabled?: boolean
    reviews?: { author: string; rating: number; text: string; when: string; mine: boolean }[]
  }
  if (!res.ok || body.enabled === false) return { enabled: false, reviews: [] }
  return {
    enabled: true,
    reviews: (body.reviews ?? []).map((r) => ({
      author: r.mine ? `${r.author} (나)` : r.author,
      rating: r.rating,
      text: r.text,
      when: new Date(r.when).toLocaleDateString('ko-KR'),
      source: 'shared' as const,
    })),
  }
}

export const submitReview = (cafeKey: string, review: Pick<Review, 'rating' | 'text' | 'author'>) =>
  post('/api/reviews', { cafeKey, device: deviceId(), rating: review.rating, text: review.text, author: review.author === '나' ? '익명' : review.author })

/**
 * 공유 가격을 가게 정보에 합친다.
 * 우선순위: 내가 등록(user) > 공유 제보(shared) > 브랜드 참고가(brand) > 없음
 * 공유 제보는 같은 이름의 메뉴만 바꾸고, 브랜드 표에 없는 메뉴는 덧붙인다.
 */
export function mergeShared<T extends { menus: MenuItem[]; priceSource: string; rating?: number; ratingCount?: number; ratingSource?: string }>(
  cafe: T,
  shared: SharedCafe | undefined,
): T & { sharedReports?: number; sharedAt?: string } {
  if (!shared) return cafe
  let next: T & { sharedReports?: number; sharedAt?: string } = cafe
  if (shared.menus.length && cafe.priceSource !== 'user' && cafe.priceSource !== 'sample') {
    const byName = new Map(cafe.menus.map((m) => [m.name, m]))
    for (const s of shared.menus) {
      // 제보에 없는 값(예: HOT 만 제보)은 기존 값을 유지
      const defined = Object.fromEntries(Object.entries(s).filter(([, v]) => v != null)) as Partial<MenuItem>
      byName.set(s.name, { ...byName.get(s.name), ...defined, name: s.name })
    }
    next = { ...next, menus: [...byName.values()], priceSource: 'shared', sharedReports: shared.reports, sharedAt: shared.updatedAt }
  }
  if (shared.ratingCount && cafe.ratingSource !== 'google' && cafe.ratingSource !== 'sample') {
    next = { ...next, rating: shared.rating, ratingCount: shared.ratingCount, ratingSource: 'shared' }
  }
  return next
}
