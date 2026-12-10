import type { MenuItem } from '../lib/types'

/** 가격대: budget=저가, mid=중가, premium=프리미엄 */
export type Tier = 'budget' | 'mid' | 'premium'

export const TIER_LABEL: Record<Tier, string> = { budget: '저가', mid: '중가', premium: '프리미엄' }

export interface Brand {
  id: string
  name: string
  tier: Tier
  /** 상호명에 이 중 하나가 들어 있으면 해당 브랜드로 분류 (소문자·공백 제거 후 비교) */
  patterns: string[]
  menus: MenuItem[]
}

/**
 * 프랜차이즈 기본 사이즈 참고가.
 * 지도 API는 메뉴 가격을 주지 않으므로 직접 관리하는 표다.
 * 브랜드 공지/앱 기준으로 주기적으로 확인해 고쳐야 하며, 특수 매장(공항·휴게소 등)은 다를 수 있다.
 * 앱 안에서 매장별로 덮어쓴 가격이 있으면 그 값이 우선한다.
 * ml 은 기본 사이즈 컵 표기 용량(ICE, 얼음 포함) 추정치다. 브랜드 공식 표기로 확인해 고칠 것.
 */
export const PRICE_TABLE_AS_OF = '2026년 12월 확인 참고가'

export const BRANDS: Brand[] = [
  {
    id: 'starbucks',
    tier: 'premium',
    name: '스타벅스',
    patterns: ['스타벅스', 'starbucks'],
    menus: [
      { name: '아메리카노', hot: 4700, ice: 4700, ml: 355 },
      { name: '카페라떼', hot: 5200, ice: 5200 },
    ],
  },
  {
    id: 'twosome',
    tier: 'premium',
    name: '투썸플레이스',
    patterns: ['투썸', 'twosome'],
    menus: [
      { name: '아메리카노', hot: 4700, ice: 4700, ml: 355 },
      { name: '카페라떼', hot: 5200, ice: 5200 },
    ],
  },
  {
    id: 'hollys',
    tier: 'premium',
    name: '할리스',
    patterns: ['할리스', 'hollys'],
    menus: [{ name: '아메리카노', hot: 4700, ice: 4700, ml: 355 }],
  },
  {
    id: 'ediya',
    tier: 'mid',
    name: '이디야커피',
    patterns: ['이디야', 'ediya'],
    menus: [
      { name: '아메리카노', hot: 3200, ice: 3200, ml: 532 },
      { name: '카페라떼', hot: 4200, ice: 4200 },
    ],
  },
  {
    id: 'mega',
    tier: 'budget',
    name: '메가MGC커피',
    patterns: ['메가커피', '메가mgc', 'megamgc', 'megacoffee'],
    menus: [
      { name: '아메리카노', hot: 1700, ice: 2000, ml: 710 },
      { name: '카페라떼', hot: 2900, ice: 2900 },
    ],
  },
  {
    id: 'compose',
    tier: 'budget',
    name: '컴포즈커피',
    patterns: ['컴포즈', 'compose'],
    menus: [
      { name: '아메리카노', hot: 1500, ice: 1800, ml: 591 },
      { name: '카페라떼', hot: 2900, ice: 2900 },
    ],
  },
  {
    id: 'paik',
    tier: 'budget',
    name: '빽다방',
    patterns: ['빽다방', 'paik'],
    menus: [
      { name: '아메리카노', hot: 1700, ice: 2000, ml: 625 },
      { name: '카페라떼', hot: 3200, ice: 3200 },
    ],
  },
  {
    id: 'theventi',
    tier: 'budget',
    name: '더벤티',
    patterns: ['더벤티', 'theventi'],
    menus: [
      { name: '아메리카노', hot: 1800, ice: 2000 },
      { name: '카페라떼', hot: 3500, ice: 3500 },
    ],
  },
  // ── 아래 브랜드는 가격 비교표(2026년 9월 기준) 참고가 또는 미확인(menus 비어 있음) ──
  { id: 'mammoth', name: '매머드커피', tier: 'budget', patterns: ['매머드커피', '매머드익스프레스', 'mammoth'], menus: [{ name: '아메리카노', ice: 1800 }] },
  {
    id: 'hasamdong',
    name: '하삼동커피',
    tier: 'budget',
    patterns: ['하삼동'],
    menus: [
      { name: '아메리카노', hot: 1800, ice: 1800 },
      { name: '카페라떼', hot: 2900, ice: 2900 },
    ],
  },
  {
    id: 'banapresso',
    name: '바나프레소',
    tier: 'budget',
    patterns: ['바나프레소', '바나커피', 'banapresso'],
    // 공식 홈페이지 테이크아웃 가격 (매장 이용 시 +500원)
    menus: [
      { name: '아메리카노', hot: 2000, ice: 2000 },
      { name: '카페라떼', hot: 3300, ice: 3300 },
    ],
  },
  {
    id: 'tenpercent',
    name: '텐퍼센트커피',
    tier: 'budget',
    patterns: ['텐퍼센트', 'tenpercent'],
    menus: [
      { name: '아메리카노', hot: 2000, ice: 2000 },
      { name: '카페라떼', hot: 3500, ice: 3500 },
    ],
  },
  { id: 'woozy', name: '우지커피', tier: 'budget', patterns: ['우지커피', 'woozy'], menus: [] },
  { id: 'terra', name: '테라커피', tier: 'budget', patterns: ['테라커피'], menus: [] },
  { id: 'gamsung', name: '감성커피', tier: 'budget', patterns: ['감성커피'], menus: [] },
  {
    id: 'angelinus',
    name: '엔제리너스',
    tier: 'premium',
    patterns: ['엔제리너스', 'angelinus', 'angel-in-us'],
    menus: [
      { name: '아메리카노', hot: 4700 },
      { name: '카페라떼', hot: 5200 },
    ],
  },
  { id: 'tomntoms', name: '탐앤탐스', tier: 'premium', patterns: ['탐앤탐스', 'tomntoms'], menus: [] },
  // 파스쿠찌: 2026-11-02 인상(평균 4.9%)에서 아메리카노·카페라떼는 동결 — 2026-12 매장 주문 메뉴판 기준
  { id: 'pascucci', name: '파스쿠찌', tier: 'premium', patterns: ['파스쿠찌', 'pascucci'], menus: [{ name: '아메리카노', hot: 4700, ice: 4700 }, { name: '카페라떼', hot: 5200, ice: 5200 }] },
  { id: 'coffeebean', name: '커피빈', tier: 'premium', patterns: ['커피빈', 'coffeebean'], menus: [{ name: '아메리카노', hot: 5000, ice: 5000 }, { name: '카페라떼', hot: 5900, ice: 5900 }] },
  { id: 'paulbassett', name: '폴바셋', tier: 'premium', patterns: ['폴바셋', 'paulbassett'], menus: [{ name: '아메리카노', hot: 4700, ice: 4700 }, { name: '카페라떼', hot: 5700, ice: 5700 }] },
]

const normalize = (s: string) => s.toLowerCase().replace(/\s+/g, '')

export function matchBrand(name: string): Brand | undefined {
  const n = normalize(name)
  return BRANDS.find((b) => b.patterns.some((p) => n.includes(p)))
}

export function brandById(id?: string): Brand | undefined {
  return id ? BRANDS.find((b) => b.id === id) : undefined
}
