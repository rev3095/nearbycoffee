/**
 * 체감가 계산: 정가에 "내가 실제로 쓰는 할인수단"을 적용한 값.
 * 할인 조건(%, 한도, 대상 브랜드)은 카드사·페이·브랜드 공식 안내를 보고 사용자가 직접 등록한다.
 * 전월 실적, 월 한도, 행사 기간은 계산에 넣지 않는다 — 1잔을 살 때 빠지는 금액만 본다.
 */

export type DiscountKind = 'pay' | 'card' | 'subscription' | 'pickup' | 'coupon'

export const KIND_LABEL: Record<DiscountKind, string> = {
  pay: '간편결제',
  card: '카드',
  subscription: '구독',
  pickup: '앱 픽업',
  coupon: '쿠폰·멤버십',
}

export interface Discount {
  id: string
  name: string
  kind: DiscountKind
  unit: 'percent' | 'won'
  value: number
  /** 퍼센트 할인의 1회 최대 할인액 (없으면 한도 없음) */
  cap?: number
  /** 적용 브랜드 id 목록. 비어 있으면 로컬 커피숍을 포함한 모든 카페 */
  brandIds: string[]
  /** 다른 할인과 함께 쓸 수 있는지. false 면 단독으로만 적용 */
  stackable: boolean
  /** now=결제할 때 바로 빠짐, later=나중에 포인트·캐시백으로 돌아옴. 없으면 now */
  timing?: 'now' | 'later'
  active: boolean
}

export interface Applied {
  price: number
  saved: number
  used: Discount[]
}

/** 결제 방법 하나: 무엇을 조합했고, 결제 순간 얼마를 내고, 나중에 얼마가 돌아오는지 */
export interface PayOption {
  key: string
  label: string
  used: Discount[]
  /** 결제 화면에 찍히는 금액 */
  pay: number
  /** 나중에 돌아오는 적립·캐시백 */
  earn: number
  /** 체감가 = pay - earn */
  net: number
}

const cut = (d: Discount, price: number): number => {
  const raw = d.unit === 'percent' ? Math.min(Math.floor((price * d.value) / 100), d.cap ?? Infinity) : d.value
  return Math.max(0, Math.min(raw, price))
}

export const appliesTo = (d: Discount, brandId?: string): boolean =>
  d.active && (d.brandIds.length === 0 || (brandId != null && d.brandIds.includes(brandId)))

function combine(price: number, list: Discount[]): PayOption {
  // 퍼센트 먼저, 정액은 그다음
  const ordered = [...list].sort((a, b) => (a.unit === b.unit ? 0 : a.unit === 'percent' ? -1 : 1))
  let running = price
  let earn = 0
  const used: Discount[] = []
  for (const d of ordered) {
    const off = cut(d, running)
    if (off <= 0) continue
    running -= off
    if (d.timing === 'later') earn += off
    used.push(d)
  }
  return {
    key: used.map((d) => d.id).sort().join('+') || 'none',
    label: used.map((d) => d.name).join(' + ') || '할인 없이 결제',
    used,
    pay: running + earn,
    earn,
    net: running,
  }
}

/**
 * 쓸 수 있는 결제 방법을 체감가가 낮은 순으로 모두 돌려준다 (첫 번째가 추천, 그다음이 차선책).
 * - 중복 가능한 할인끼리는 함께 적용한 조합도 후보에 넣는다
 * - 단독 할인은 하나만, 다른 할인 없이 적용한다
 */
export function rankOptions(price: number, brandId: string | undefined, discounts: Discount[]): PayOption[] {
  const usable = discounts.filter((d) => appliesTo(d, brandId) && d.value > 0)
  const stack = usable.filter((d) => d.stackable)
  const candidates = [combine(price, []), ...usable.map((d) => combine(price, [d]))]
  if (stack.length > 1) candidates.push(combine(price, stack))

  const seen = new Set<string>()
  return candidates
    .filter((c) => (seen.has(c.key) ? false : (seen.add(c.key), true)))
    .sort((a, b) => a.net - b.net || a.pay - b.pay || a.used.length - b.used.length)
}

/** 가장 싸지는 조합의 체감가 */
export function applyDiscounts(price: number, brandId: string | undefined, discounts: Discount[]): Applied {
  const best = rankOptions(price, brandId, discounts)[0]
  return { price: best.net, saved: price - best.net, used: best.used }
}

export const describe = (d: Discount): string =>
  d.unit === 'percent'
    ? `${d.value}%${d.cap ? ` (최대 ${d.cap.toLocaleString('ko-KR')}원)` : ''}`
    : `${d.value.toLocaleString('ko-KR')}원`
