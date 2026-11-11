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

export function pinClass(c: CafeView, selectedId: string | null, cheapestId?: string): string {
  return [
    'pin',
    `pin--${c.category}`,
    c.americano == null ? 'pin--unknown' : '',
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
 * 지도 이름표 HTML: 윗줄 가격(+용량), 아랫줄 이름.
 * 가게 이름은 외부(네이버) 데이터라 반드시 escape 한다.
 */
export function pinHtml(c: CafeView, cheapestId?: string): string {
  const top =
    c.americano != null
      ? `<span class="pin__top">${c.id === cheapestId ? '<em>최저</em>' : ''}<b>${c.americano.toLocaleString('ko-KR')}</b>${c.ml ? `<i>${c.ml}ml</i>` : ''}</span>`
      : ''
  return `${top}<span class="pin__name">${escapeHtml(pinName(c))}</span>`
}

export function pinZ(c: CafeView, selectedId: string | null, cheapestId?: string): number {
  if (c.id === selectedId) return 300
  if (c.id === cheapestId) return 200
  return c.americano != null ? 100 : 50
}
