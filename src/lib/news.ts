import type { Brand } from '../data/franchises'

export interface NewsEntry {
  title: string
  summary: string
  url: string
  date: string
}

export interface NewsTopic {
  key: 'discount' | 'event' | 'new' | 'discontinued'
  label: string
  items: NewsEntry[]
}

export interface BrandNews {
  brand: string
  fetchedAt: string
  topics: NewsTopic[]
}

/** 브랜드 최신 소식 (서버 api/brand-news.ts 가 네이버 뉴스 검색을 주제별로 분류해 돌려준다) */
export async function fetchBrandNews(brand: Brand): Promise<BrandNews> {
  const params = new URLSearchParams({ brand: brand.name, aliases: brand.patterns.join(',') })
  const res = await fetch(`/api/brand-news?${params}`)
  const data = (await res.json().catch(() => ({}))) as BrandNews & { error?: string }
  if (!res.ok) throw new Error(data.error ?? `소식을 불러오지 못했어요 (${res.status})`)
  return data
}

export function timeAgo(iso: string): string {
  const diff = Date.now() - Date.parse(iso)
  const m = Math.round(diff / 60000)
  if (m < 60) return `${Math.max(m, 1)}분 전`
  const h = Math.round(m / 60)
  if (h < 24) return `${h}시간 전`
  const d = Math.round(h / 24)
  return d < 30 ? `${d}일 전` : new Date(iso).toLocaleDateString('ko-KR')
}
