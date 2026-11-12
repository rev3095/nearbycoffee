// 블로그 추정가 (서버 api/price-estimate.ts) — 가격을 모르는 가게의 빈칸을 임시로 채운다
import type { Cafe, MenuItem, Temp } from './types'

export interface Estimate {
  price?: number
  count: number
  latest?: string
  samples: { price: number; date: string; url: string; title: string }[]
}

/** 주소에서 동네 이름 하나 (검색 정확도용) */
const areaOf = (address?: string) => address?.match(/\S+(동|가)(?=\s|$)/)?.[0] ?? ''

export async function fetchEstimate(cafe: Pick<Cafe, 'name' | 'address'>): Promise<Estimate | null> {
  const params = new URLSearchParams({ name: cafe.name, area: areaOf(cafe.address) })
  const res = await fetch(`/api/price-estimate?${params}`)
  if (!res.ok) return null
  return (await res.json()) as Estimate
}

const isAmericano = (m: MenuItem) => m.name.replace(/\s+/g, '').includes('아메리카노')

/** 가격을 모르는 가게(none)에만 추정가를 붙인다. 브랜드·공유·내 가격이 있으면 건드리지 않는다. */
export function applyEstimate<T extends Cafe>(cafe: T, est: Estimate | null | undefined): T {
  if (!est?.price || cafe.priceSource !== 'none') return cafe
  return {
    ...cafe,
    menus: [...cafe.menus.filter((m) => !isAmericano(m)), { name: '아메리카노', hot: est.price, ice: est.price }],
    priceSource: 'estimate',
    estimate: { count: est.count, latest: est.latest, url: est.samples[0]?.url, title: est.samples[0]?.title },
  }
}

/** 한 번 탭 제보용: 지금 메뉴에 선택한 온도의 아메리카노 가격만 바꿔 끼운다 */
export function withAmericano(cafe: Pick<Cafe, 'menus' | 'priceSource'>, temp: Temp, price: number): MenuItem[] {
  // 추정가로 만든 아메리카노 줄은 버리고 새로 (추정값이 다른 온도에 남지 않게)
  const base = cafe.priceSource === 'estimate' ? cafe.menus.filter((m) => !isAmericano(m)) : cafe.menus
  const current = base.find(isAmericano)
  const next: MenuItem = { ...(current ?? { name: '아메리카노' }), [temp]: price }
  return current ? base.map((m) => (m === current ? next : m)) : [...base, next]
}
