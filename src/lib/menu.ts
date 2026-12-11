// 메뉴 찾기: 카테고리·키워드 사전, 브랜드 메뉴 카탈로그(정적 JSON), 동네 키워드 검색, 신메뉴 소식
import { brandById } from '../data/franchises'

export type MenuCat = 'c' | 'n' | 'b' | 't' | 'd'

export const CATEGORIES: { key: MenuCat | 'all'; label: string }[] = [
  { key: 'all', label: '전체' },
  { key: 'c', label: '커피' },
  { key: 'n', label: '논커피' },
  { key: 'b', label: '베버리지' },
  { key: 't', label: '티' },
  { key: 'd', label: '디저트' },
]
export const CAT_LABEL: Record<MenuCat, string> = { c: '커피', n: '논커피', b: '에이드·스무디', t: '티', d: '디저트' }

/** 검색 키워드 사전: 같은 맛을 가리키는 말을 한데 묶는다 (말차 = 녹차 = 그린티) */
export const KEYWORDS: { key: string; words: string[] }[] = [
  { key: '말차', words: ['말차', '녹차', '그린티'] },
  { key: '딸기', words: ['딸기', '스트로베리'] },
  { key: '초코', words: ['초코', '초콜릿', '모카', '자바칩'] },
  { key: '바닐라', words: ['바닐라'] },
  { key: '밀크티', words: ['밀크티', '얼그레이', '로얄'] },
  { key: '흑당', words: ['흑당', '달고나'] },
  { key: '고구마', words: ['고구마'] },
  { key: '토피넛', words: ['토피넛', '헤이즐넛'] },
  { key: '연유', words: ['연유', '돌체', '스페니쉬'] },
  { key: '콜드브루', words: ['콜드브루', '콜드 브루'] },
  { key: '디카페인', words: ['디카페인'] },
  { key: '복숭아', words: ['복숭아', '피치'] },
  { key: '자몽', words: ['자몽'] },
  { key: '레몬·유자', words: ['레몬', '유자'] },
  { key: '요거트', words: ['요거트'] },
  { key: '프라페', words: ['프라페', '프라푸치노', '플랫치노', '빽스치노', '블렌디드', '퐁크러쉬'] },
  { key: '케이크', words: ['케이크', '티라미수', '카스텔라', '아이스박스', '생크림'] },
  { key: '크로플', words: ['크로플', '와플', '크룽지'] },
  { key: '아이스크림', words: ['아이스크림'] },
]

/** 동네 카페에서 요즘 많이 찾는 키워드 (브랜드 카탈로그에 없어도 동네 검색으로 찾는다) */
export const TRENDING = ['말차', '딸기', '흑임자', '밀크티', '아인슈페너', '소금빵', '크로플', '케이크', '휘낭시에', '디카페인']

const flat = (s: string) => s.toLowerCase().replace(/\s+/g, '')

/** 검색어를 사전의 낱말 묶음으로 넓힌다: "말차라떼" → ["말차라떼", "말차", "녹차", "그린티"] */
export function expandQuery(q: string): string[] {
  const f = flat(q)
  if (!f) return []
  const group = KEYWORDS.find((k) => k.words.some((w) => f.includes(flat(w)) || flat(w).includes(f)))
  return [...new Set([f, ...(group?.words.map(flat) ?? [])])]
}

/** 동네 검색에 쓸 핵심 낱말: "말차라떼" → "말차" (사전에 있으면 대표어, 없으면 입력 그대로) */
export function coreKeyword(q: string): string {
  const f = flat(q)
  const group = KEYWORDS.find((k) => k.words.some((w) => f.includes(flat(w))))
  return group ? group.words.find((w) => f.includes(flat(w)))! : q.trim()
}

export interface CatalogMenu {
  id: string
  brandId: string
  brand: string
  name: string
  cat: MenuCat
  price?: number
  /** 공식 홈페이지에서 확인하지 못한 초안 항목 */
  unverified?: boolean
  /** 공식 사이트에서 신메뉴로 표시된 항목 */
  isNew?: boolean
  flatName: string
}

export interface BrandMeta {
  /** official=공식 목록 확인, partial=일부만 확인, draft=미확인 초안 */
  status: 'official' | 'partial' | 'draft'
  source: string
  checked: string
}

let catalogPromise: Promise<{ asOf: string; note: string; meta: Record<string, BrandMeta>; menus: CatalogMenu[] }> | null = null

/** 브랜드 메뉴 카탈로그 — 공식 홈페이지 메뉴명으로 만든 정적 파일(압축 약 10KB), 탭을 처음 열 때 한 번만 받는다 */
export function loadCatalog() {
  catalogPromise ??= fetch('/data/menu-catalog.json')
    .then((r) => r.json())
    .then((doc: { asOf: string; note: string; meta?: Record<string, BrandMeta>; fresh?: Record<string, string[]>; brands: Record<string, [string, MenuCat, number?, number?][]> }) => ({
      asOf: doc.asOf,
      note: doc.note,
      meta: doc.meta ?? {},
      menus: Object.entries(doc.brands).flatMap(([brandId, list]) => {
        const fresh = new Set(doc.fresh?.[brandId] ?? [])
        return list.map(([name, cat, price, unverified]) => ({
          id: `${brandId}:${name}`,
          brandId,
          brand: brandById(brandId)?.name ?? brandId,
          name,
          cat,
          price: price || undefined,
          unverified: !!unverified,
          isNew: fresh.has(name),
          flatName: flat(name),
        }))
      }),
    }))
    .catch((e) => {
      catalogPromise = null
      throw e
    })
  return catalogPromise
}

export function searchCatalog(menus: CatalogMenu[], q: string, cat: MenuCat | 'all'): CatalogMenu[] {
  const words = expandQuery(q)
  return menus.filter((m) => (cat === 'all' || m.cat === cat) && (!words.length || words.some((w) => m.flatName.includes(w) || flat(m.brand).includes(w))))
}

export interface LocalHit {
  name: string
  category: string
  address: string
  mapx: string
  mapy: string
  mentions: number
  blog?: { title: string; url: string }
}

const localCache = new Map<string, Promise<LocalHit[]>>()

/** 동네 카페 키워드 검색 (같은 검색은 이번 방문 동안 다시 부르지 않는다) */
export function searchLocal(area: string, q: string): Promise<LocalHit[]> {
  const key = `${area}|${q}`
  if (!localCache.has(key)) {
    localCache.set(
      key,
      fetch(`/api/menu-search?${new URLSearchParams({ area, q })}`)
        .then(async (r) => {
          const body = (await r.json().catch(() => ({}))) as { items?: LocalHit[]; error?: string }
          if (!r.ok) throw new Error(body.error ?? '동네 검색에 실패했어요.')
          return body.items ?? []
        })
        .catch((e) => {
          localCache.delete(key)
          throw e
        }),
    )
  }
  return localCache.get(key)!
}

export interface NewMenu {
  brand: string
  title: string
  url: string
  date: string
}

let newsPromise: Promise<NewMenu[]> | null = null
export function loadNewMenus(): Promise<NewMenu[]> {
  newsPromise ??= fetch('/api/new-menus')
    .then((r) => (r.ok ? r.json() : { items: [] }))
    .then((b: { items?: NewMenu[] }) => b.items ?? [])
    .catch(() => [])
  return newsPromise
}

/** 지역 빠른 선택 (우리 목록). 그 밖의 지역은 '내 위치'나 검색창으로 전국 어디든 된다. */
export const REGIONS: { group: string; areas: string[] }[] = [
  {
    group: '서울',
    areas: ['강남구', '강동구', '강북구', '강서구', '관악구', '광진구', '구로구', '금천구', '노원구', '도봉구', '동대문구', '동작구', '마포구', '서대문구', '서초구', '성동구', '성북구', '송파구', '양천구', '영등포구', '용산구', '은평구', '종로구', '중구', '중랑구'].map(
      (g) => `서울 ${g}`,
    ),
  },
  { group: '용인', areas: ['용인 수지구', '용인 기흥구', '용인 처인구'] },
  {
    group: '인기 동네',
    areas: ['연남동', '성수동', '망원동', '한남동', '익선동', '서촌', '송리단길', '보정동 카페거리', '수지구청역', '동백'],
  },
]
