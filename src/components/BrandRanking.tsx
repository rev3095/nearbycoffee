import { useMemo, useState } from 'react'
import { BRANDS, PRICE_TABLE_AS_OF, TIER_LABEL, type Brand, type Tier } from '../data/franchises'
import { americanoPrice, won } from '../lib/cafe'
import { applyDiscounts, type Applied, type Discount } from '../lib/discount'
import type { Temp } from '../lib/types'
import '../renewal.css'
import BrandNews from './BrandNews'

interface Props {
  temp: Temp
  discounts: Discount[]
  /** 지금 지도에 보이는 브랜드별 매장 수 */
  nearby: Record<string, number>
  onOpenDiscounts: () => void
}

interface Row {
  brand: Brand
  list?: number
  applied?: Applied
}

const TIERS: ('all' | Tier)[] = ['all', 'budget', 'mid', 'premium']

/** 프랜차이즈 아메리카노를 체감가(내 할인 적용가) 순으로 줄 세운다. */
export default function BrandRanking({ temp, discounts, nearby, onOpenDiscounts }: Props) {
  const [tier, setTier] = useState<'all' | Tier>('all')
  const [openId, setOpenId] = useState<string | null>(null)
  const activeCount = discounts.filter((d) => d.active).length

  const rows = useMemo<Row[]>(() => {
    const list = BRANDS.filter((b) => tier === 'all' || b.tier === tier).map((brand) => {
      const price = americanoPrice(brand.menus, temp)
      return { brand, list: price, applied: price != null ? applyDiscounts(price, brand.id, discounts) : undefined }
    })
    const big = Number.MAX_SAFE_INTEGER
    return list.sort((a, b) => (a.applied?.price ?? big) - (b.applied?.price ?? big) || (a.list ?? big) - (b.list ?? big))
  }, [tier, temp, discounts])

  let rank = 0

  return (
    <section className="ranking" aria-label="브랜드 아메리카노 비교">
      <div className="card ranking__intro">
        <h2>브랜드 아메리카노 {activeCount ? '체감가' : '정가'} 순위</h2>
        <p>
          {temp === 'ice' ? 'ICE' : 'HOT'} · 기본 사이즈 · {PRICE_TABLE_AS_OF}.{' '}
          {activeCount ? (
            <>내 할인 {activeCount}개를 적용한 값이에요.</>
          ) : (
            <>
              <button type="button" className="link" onClick={onOpenDiscounts}>
                내 할인수단을 등록
              </button>
              하면 실제로 내는 값 순서로 다시 정렬돼요.
            </>
          )}
        </p>
      </div>

      <div className="chips" role="tablist" aria-label="가격대">
        {TIERS.map((t) => (
          <button key={t} type="button" role="tab" aria-selected={tier === t} className="chip" onClick={() => setTier(t)}>
            {t === 'all' ? '전체' : TIER_LABEL[t]}
          </button>
        ))}
      </div>

      <ol className="ranking__list">
        {rows.map(({ brand, list, applied }) => {
          const open = openId === brand.id
          const priced = applied != null
          if (priced) rank += 1
          const discounted = priced && applied.saved > 0
          return (
            <li key={brand.id} className={`card ranking__row${rank === 1 && priced ? ' is-top' : ''}`}>
              <button type="button" className="ranking__head" aria-expanded={open} onClick={() => setOpenId(open ? null : brand.id)}>
                <span className="ranking__rank">{priced ? rank : '–'}</span>
                <span className="ranking__name">
                  <b>{brand.name}</b>
                  <small>
                    {TIER_LABEL[brand.tier]}
                    {nearby[brand.id] ? ` · 지도에 ${nearby[brand.id]}곳` : ''}
                    {discounted ? ` · ${applied.used.map((d) => d.name).join(' + ')}` : ''}
                  </small>
                </span>
                <span className="ranking__price">
                  {priced ? (
                    <>
                      {discounted && <s>{won(list)}</s>}
                      <strong>{won(applied.price)}</strong>
                    </>
                  ) : (
                    <span className="cafe__noprice">가격 확인 필요</span>
                  )}
                </span>
              </button>

              {open && (
                <div className="ranking__body">
                  {brand.menus.length > 0 ? (
                    <table className="menu">
                      <thead>
                        <tr>
                          <th>메뉴</th>
                          <th>HOT</th>
                          <th>ICE</th>
                        </tr>
                      </thead>
                      <tbody>
                        {brand.menus.map((m) => (
                          <tr key={m.name}>
                            <td>{m.name}</td>
                            <td>{won(m.hot)}</td>
                            <td>{won(m.ice)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  ) : (
                    <p className="detail__note">아직 공식 가격을 확인하지 못한 브랜드예요.</p>
                  )}
                  <BrandNews brand={brand} />
                </div>
              )}
            </li>
          )
        })}
      </ol>
    </section>
  )
}
