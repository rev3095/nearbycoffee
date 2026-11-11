/**
 * 브랜드별 멤버십·적립·쿠폰 지원 정보.
 * 공식 API 가 없어 직접 관리하는 표다. verified 가 false 인 항목은 화면에 "확인 필요"로 표시된다.
 * 공식 앱·홈페이지에서 확인한 뒤 verified: true 와 checkedAt 을 채울 것.
 */
export interface Benefits {
  /** 멤버십 이름. 없으면 멤버십 미지원 */
  membership?: string
  /** 적립 방식 한 줄 설명 */
  earn?: string
  /** 스탬프(별) 몇 개에 무료 음료 1잔인지. 적립 가치 계산에 쓴다 */
  stampsForFree?: number
  /** 앱 쿠폰 지원 */
  coupon?: boolean
  /** 브랜드 앱 주문(스마트오더) 지원 */
  appOrder?: boolean
  verified: boolean
  checkedAt?: string
}

export const BENEFITS: Record<string, Benefits> = {
  starbucks: { membership: '스타벅스 리워드', earn: '사이렌 오더·등록 카드 결제 시 별 적립', stampsForFree: 12, coupon: true, appOrder: true, verified: false },
  twosome: { membership: '투썸하트', earn: '결제 금액 기준 적립', coupon: true, appOrder: true, verified: false },
  hollys: { membership: '할리스 멤버십', earn: '결제 시 적립', coupon: true, appOrder: true, verified: false },
  ediya: { membership: '이디야 멤버스', earn: '음료 구매 시 스탬프 적립', coupon: true, appOrder: true, verified: false },
  mega: { membership: '메가MGC커피 멤버십', earn: '음료 1잔당 스탬프 1개', stampsForFree: 10, coupon: true, appOrder: true, verified: false },
  compose: { membership: '컴포즈커피 멤버십', earn: '음료 1잔당 스탬프 1개', stampsForFree: 10, coupon: true, appOrder: true, verified: false },
  paik: { membership: '빽다방 멤버십', earn: '음료 구매 시 스탬프 적립', coupon: true, appOrder: true, verified: false },
  theventi: { membership: '더벤티 멤버십', earn: '음료 구매 시 스탬프 적립', coupon: true, appOrder: true, verified: false },
}

/** 로컬 커피숍은 방문자가 직접 표시한다 */
export interface LocalBenefits {
  stamp?: boolean
  coupon?: boolean
  membership?: boolean
}

export const LOCAL_BENEFIT_LABEL: Record<keyof LocalBenefits, string> = {
  stamp: '스탬프 적립',
  coupon: '쿠폰',
  membership: '멤버십',
}
