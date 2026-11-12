export type Category = 'franchise' | 'local'
export type Temp = 'hot' | 'ice'
export type Provider = 'demo' | 'naver' | 'google'

export interface LatLng {
  lat: number
  lng: number
}

/** 메뉴 상태 태그: 신상품 / 인기 / 행사 / 품절(마감) */
export type MenuTag = 'new' | 'hot' | 'sale' | 'soldout'

export interface MenuItem {
  name: string
  hot?: number
  ice?: number
  /** 기본 사이즈 컵 용량(ml). ICE 기준, HOT 이 다르면 mlHot */
  ml?: number
  mlHot?: number
  tags?: MenuTag[]
}

export interface Review {
  author: string
  rating: number
  text: string
  when?: string
  /** shared = 공유 DB 에 저장된 다른 사람(또는 나)의 리뷰 */
  source: 'google' | 'user' | 'sample' | 'shared'
}

/** 가격 출처: brand=프랜차이즈 참고가, user=내가 등록, shared=여러 사람 제보 중앙값, sample=데모용 가상 데이터, none=미등록 */
export type PriceSource = 'brand' | 'user' | 'shared' | 'estimate' | 'sample' | 'none'

export interface Cafe extends LatLng {
  id: string
  name: string
  category: Category
  brandId?: string
  address?: string
  menus: MenuItem[]
  priceSource: PriceSource
  rating?: number
  ratingCount?: number
  ratingSource?: 'google' | 'user' | 'shared' | 'sample'
  reviews: Review[]
  /** 공유 가격일 때: 최근 180일 제보 수와 마지막 제보 시각 */
  sharedReports?: number
  sharedAt?: string
  /** 블로그 추정가일 때: 근거 글 수, 가장 최근 글 날짜, 대표 근거 글 */
  estimate?: { count: number; latest?: string; url?: string; title?: string }
  /** 구글 지도 상세 페이지 등 외부 링크 */
  link?: string
}

/** 화면 표시용: 선택한 HOT/ICE 기준 아메리카노 가격과 검색 중심으로부터의 거리 포함 */
export interface CafeView extends Cafe {
  americano?: number
  /** 할인 적용 전 정가. 내 할인이 적용돼 americano 가 낮아졌을 때만 들어 있다 */
  listPrice?: number
  /** 아메리카노 기본 사이즈 용량(ml) */
  ml?: number
  distance: number
}
