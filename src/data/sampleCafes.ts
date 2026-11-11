import type { Cafe, LatLng, Review } from '../lib/types'
import { brandById } from './franchises'

/** 데모 모드의 기준 위치 (서울 마포구 연남동 부근) */
export const DEMO_CENTER: LatLng = { lat: 37.5612, lng: 126.9243 }

const r = (author: string, rating: number, text: string): Review => ({
  author,
  rating,
  text,
  when: '샘플',
  source: 'sample',
})

function franchise(id: string, brandId: string, dLat: number, dLng: number, rating: number, count: number): Cafe {
  const brand = brandById(brandId)!
  return {
    id: `s:${id}`,
    name: `${brand.name} 샘플점`,
    category: 'franchise',
    brandId,
    lat: DEMO_CENTER.lat + dLat,
    lng: DEMO_CENTER.lng + dLng,
    address: '데모용 가상 지점',
    menus: brand.menus,
    priceSource: 'brand',
    rating,
    ratingCount: count,
    ratingSource: 'sample',
    reviews: [r('샘플 손님', Math.round(rating), '데모 화면용 예시 리뷰입니다.')],
  }
}

/** 로컬 카페는 전부 가상의 가게다. 실제 상호·가격과 무관하다. */
export const SAMPLE_CAFES: Cafe[] = [
  franchise('f1', 'starbucks', 0.0021, -0.0034, 4.2, 812),
  franchise('f2', 'mega', -0.0012, 0.0018, 4.0, 264),
  franchise('f3', 'compose', 0.0009, 0.0041, 4.1, 198),
  franchise('f4', 'ediya', -0.0031, -0.0022, 3.9, 143),
  franchise('f5', 'twosome', 0.0036, 0.0012, 4.1, 377),
  franchise('f6', 'paik', -0.0024, 0.0047, 4.0, 221),
  {
    id: 's:l1',
    name: '느린오후 커피',
    category: 'local',
    lat: DEMO_CENTER.lat + 0.0006,
    lng: DEMO_CENTER.lng - 0.0011,
    address: '데모용 가상 가게',
    menus: [
      { name: '아메리카노', hot: 3500, ice: 4000, ml: 420 },
      { name: '카페라떼', hot: 4500, ice: 5000 },
      { name: '핸드드립', hot: 6000, ice: 6500, ml: 300, tags: ['hot'] },
    ],
    priceSource: 'sample',
    rating: 4.7,
    ratingCount: 126,
    ratingSource: 'sample',
    reviews: [
      r('창가자리', 5, '창가 자리 햇살이 좋아요. 산미 있는 원두를 고를 수 있어요.'),
      r('동네주민', 4, '조용해서 책 읽기 좋은 곳.'),
    ],
  },
  {
    id: 's:l2',
    name: '골목 로스터스',
    category: 'local',
    lat: DEMO_CENTER.lat - 0.0019,
    lng: DEMO_CENTER.lng - 0.0006,
    address: '데모용 가상 가게',
    menus: [
      { name: '아메리카노', hot: 2500, ice: 2500, ml: 473, tags: ['sale'] },
      { name: '카페라떼', hot: 3500, ice: 3500 },
      { name: '콜드브루', ice: 3800, ml: 473, tags: ['soldout'] },
    ],
    priceSource: 'sample',
    rating: 4.5,
    ratingCount: 89,
    ratingSource: 'sample',
    reviews: [r('출근길', 5, '테이크아웃 가격이 착하고 직접 볶은 원두라 고소해요.')],
  },
  {
    id: 's:l3',
    name: '카페 모카포트',
    category: 'local',
    lat: DEMO_CENTER.lat + 0.0028,
    lng: DEMO_CENTER.lng + 0.0033,
    address: '데모용 가상 가게',
    menus: [
      { name: '아메리카노', hot: 4500, ice: 5000, ml: 355 },
      { name: '플랫화이트', hot: 5500, ice: 5500, ml: 240, tags: ['hot'] },
    ],
    priceSource: 'sample',
    rating: 4.6,
    ratingCount: 302,
    ratingSource: 'sample',
    reviews: [r('주말산책', 5, '플랫화이트가 진하고 LP 음악이 계속 나와요.')],
  },
  {
    id: 's:l4',
    name: '달빛다방',
    category: 'local',
    lat: DEMO_CENTER.lat - 0.0008,
    lng: DEMO_CENTER.lng + 0.0031,
    address: '데모용 가상 가게',
    menus: [
      { name: '아메리카노', hot: 3000, ice: 3500, ml: 473 },
      { name: '바닐라라떼', hot: 4500, ice: 4500, ml: 473, tags: ['new'] },
    ],
    priceSource: 'sample',
    rating: 4.3,
    ratingCount: 57,
    ratingSource: 'sample',
    reviews: [r('야근러', 4, '밤 늦게까지 열어서 자주 가요.')],
  },
  {
    id: 's:l5',
    name: '오월의 커피집',
    category: 'local',
    lat: DEMO_CENTER.lat + 0.0015,
    lng: DEMO_CENTER.lng - 0.0045,
    address: '데모용 가상 가게',
    menus: [
      { name: '아메리카노', hot: 1900, ice: 2300, ml: 591 },
      { name: '카페라떼', hot: 2900, ice: 3300 },
    ],
    priceSource: 'sample',
    rating: 4.4,
    ratingCount: 71,
    ratingSource: 'sample',
    reviews: [r('학생', 4, '가성비 좋은 테이크아웃 전문점.')],
  },
  {
    id: 's:l6',
    name: '필름 & 빈',
    category: 'local',
    lat: DEMO_CENTER.lat - 0.0035,
    lng: DEMO_CENTER.lng + 0.0009,
    address: '데모용 가상 가게',
    menus: [],
    priceSource: 'none',
    rating: 4.8,
    ratingCount: 44,
    ratingSource: 'sample',
    reviews: [r('필름카메라', 5, '가격은 아직 등록 전이에요. 다녀온 분이 등록해 주세요!')],
  },
]
