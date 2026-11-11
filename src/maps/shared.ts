import type { CafeView, LatLng } from '../lib/types'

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

/** 가격 + 용량을 나눠 담은 가격표 HTML. 값은 숫자와 고정 문구뿐이라 그대로 넣어도 안전하다. */
export function pinHtml(c: CafeView, cheapestId?: string): string {
  const ml = c.ml ? `<i>${c.ml}ml</i>` : ''
  return `<b>${pinLabel(c, cheapestId)}</b>${ml}`
}

export function pinZ(c: CafeView, selectedId: string | null, cheapestId?: string): number {
  if (c.id === selectedId) return 300
  if (c.id === cheapestId) return 200
  return c.americano != null ? 100 : 50
}
