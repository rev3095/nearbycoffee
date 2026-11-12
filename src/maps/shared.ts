import { brandById } from '../data/franchises'
import type { CafeView, LatLng } from '../lib/types'
import './pins.css'

export interface MapProps {
  center: LatLng
  /** 실시간 추적 중인 내 위치 (없으면 표시 안 함) */
  me?: LatLng | null
  cafes: CafeView[]
  selectedId: string | null
  cheapestId?: string
  onSelect: (id: string) => void
  onMove: (center: LatLng) => void
  onError: (message: string) => void
}

/**
 * 가격대 색 (아메리카노, 선택한 HOT/ICE·내 할인 적용 후 기준)
 *  - low  초록: ~2,500원  (저가 프랜차이즈 수준)
 *  - mid  파랑: ~4,000원  (동네 로컬 수준)
 *  - high 빨강: 4,000원 초과 (고급)
 */
export const PRICE_TIERS = { low: 2500, mid: 4000 }
export type PriceTier = 'low' | 'mid' | 'high'

export function priceTier(price?: number): PriceTier | undefined {
  if (price == null) return undefined
  return price <= PRICE_TIERS.low ? 'low' : price <= PRICE_TIERS.mid ? 'mid' : 'high'
}

export function pinClass(c: CafeView, selectedId: string | null, cheapestId?: string): string {
  const tier = priceTier(c.americano)
  return [
    'pin',
    `pin--${c.category}`,
    tier ? `pin--tier-${tier}` : 'pin--unknown',
    c.priceSource === 'estimate' ? 'pin--estimate' : '',
    c.id === cheapestId ? 'is-cheapest' : '',
    c.id === selectedId ? 'is-selected' : '',
  ]
    .filter(Boolean)
    .join(' ')
}

/** 지도 위 가격표. 값은 숫자와 고정 문구뿐이라 HTML 로 넣어도 안전하다. */
export function pinLabel(c: CafeView, cheapestId?: string): string {
  const price = c.americano != null ? c.americano.toLocaleString('ko-KR') : '가격 ?'
  return c.id === cheapestId ? `최저 ${price}` : price
}

const escapeHtml = (s: string) =>
  s.replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch]!)

/** 지도 이름표: 프랜차이즈는 브랜드 이름, 로컬 커피숍은 가게 이름 */
export function pinName(c: CafeView): string {
  return c.category === 'franchise' ? (brandById(c.brandId)?.name ?? c.name) : c.name
}

/**
 * 지도 이름표 HTML: 윗줄 카페 이름, 아랫줄 가격 + ml. 가격을 모르면 이름만.
 * 가게 이름은 외부(네이버) 데이터라 반드시 escape 한다.
 */
export function pinHtml(c: CafeView, cheapestId?: string): string {
  const name = `<span class="pin__name">${escapeHtml(pinName(c))}</span>`
  if (c.americano == null) return name
  // 블로그 추정가는 ≈ 를 붙여 확정 가격과 구분
  const best = c.id === cheapestId ? '<em>최저</em>' : c.priceSource === 'estimate' ? '<em>≈</em>' : ''
  const ml = c.ml ? `<i>${c.ml}ml</i>` : ''
  return `${name}<span class="pin__price">${best}<b>${c.americano.toLocaleString('ko-KR')}</b>${ml}</span>`
}

export function pinZ(c: CafeView, selectedId: string | null, cheapestId?: string): number {
  if (c.id === selectedId) return 300
  if (c.id === cheapestId) return 200
  return c.americano != null ? 100 : 50
}
