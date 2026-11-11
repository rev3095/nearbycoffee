import { useMemo, useState } from 'react'
import { BENEFITS, LOCAL_BENEFIT_LABEL, type LocalBenefits } from '../data/benefits'
import { won } from '../lib/cafe'
import { rankOptions, type Discount } from '../lib/discount'
import type { CafeView } from '../lib/types'

interface Props {
  cafe: CafeView
  discounts: Discount[]
  localBenefits: LocalBenefits
  onToggleLocalBenefit: (key: keyof LocalBenefits) => void
  onOpenDiscounts: () => void
}

const RANK_LABEL = ['추천', '차선']

/** 이 가게에서 가장 합리적인 결제 방법과 차선책, 멤버십·적립·쿠폰 지원 여부 */
export default function PayAdvisor({ cafe, discounts, localBenefits, onToggleLocalBenefit, onOpenDiscounts }: Props) {
  const base = cafe.listPrice ?? cafe.americano
  const brand = cafe.brandId ? BENEFITS[cafe.brandId] : undefined
  const options = useMemo(() => (base != null ? rankOptions(base, cafe.brandId, discounts) : []), [base, cafe.brandId, discounts])
  const [picked, setPicked] = useState<string | null>(null)
  const chosen = options.find((o) => o.key === picked) ?? options[0]
  const hasDiscounts = options.length > 1
  // 멤버십(스탬프) 적립은 어떤 결제 방법과도 함께 챙길 수 있다고 보고 모든 방법에 덧붙인다
  const hasEarn = Boolean(brand?.membership) || Boolean(localBenefits.stamp) || Boolean(localBenefits.membership)
  const withEarn = (label: string) => (hasEarn ? `${label} + 멤버십 적립` : label)

  // 스탬프 n개 = 무료 1잔 → 1잔 살 때마다 정가의 1/n 만큼 쌓이는 셈
  const stampValue = brand?.stampsForFree && base != null ? Math.round(base / brand.stampsForFree / 10) * 10 : 0

  return (
    <div className="card detail__block advisor">
      <div className="detail__block-head">
        <h3>결제 · 적립</h3>
        {brand && !brand.verified && <small>브랜드 정보 확인 필요</small>}
      </div>

      {cafe.category === 'franchise' ? (
        <ul className="advisor__facts">
          <li className={brand?.membership ? 'is-yes' : ''}>
            <b>멤버십</b>
            {brand?.membership ?? '정보 없음'}
          </li>
          <li className={brand?.earn ? 'is-yes' : ''}>
            <b>적립</b>
            {brand?.earn ?? '정보 없음'}
          </li>
          <li className={brand?.coupon ? 'is-yes' : ''}>
            <b>쿠폰</b>
            {brand?.coupon == null ? '정보 없음' : brand.coupon ? '앱 쿠폰 지원' : '미지원'}
          </li>
          <li className={brand?.appOrder ? 'is-yes' : ''}>
            <b>앱 주문</b>
            {brand?.appOrder == null ? '정보 없음' : brand.appOrder ? '지원' : '미지원'}
          </li>
        </ul>
      ) : (
        <>
          <div className="chips">
            {(Object.keys(LOCAL_BENEFIT_LABEL) as (keyof LocalBenefits)[]).map((k) => (
              <button key={k} type="button" className="chip" aria-pressed={Boolean(localBenefits[k])} aria-selected={Boolean(localBenefits[k])} onClick={() => onToggleLocalBenefit(k)}>
                {LOCAL_BENEFIT_LABEL[k]} {localBenefits[k] ? '있음' : '?'}
              </button>
            ))}
          </div>
          <p className="detail__note">다녀온 가게라면 눌러서 표시해 주세요.</p>
        </>
      )}

      {base == null ? (
        <p className="detail__note">아메리카노 가격을 등록하면 결제 방법을 비교해 드려요.</p>
      ) : !hasDiscounts && !hasEarn ? (
        <p className="detail__note">
          이 가게에 쓸 수 있는 내 할인이 없어요.{' '}
          <button type="button" className="link" onClick={onOpenDiscounts}>
            할인수단 등록
          </button>
        </p>
      ) : (
        <>
          <ol className="advisor__options" role="radiogroup" aria-label="결제 방법">
            {options.map((o, i) => (
              <li key={o.key}>
                <button
                  type="button"
                  role="radio"
                  aria-checked={chosen?.key === o.key}
                  className={`advisor__option${i === 0 ? ' is-best' : ''}`}
                  onClick={() => setPicked(o.key)}
                >
                  <span className="advisor__rank">{RANK_LABEL[i] ?? i + 1}</span>
                  <span className="advisor__label">
                    <b>{withEarn(o.label)}</b>
                    <small>
                      결제 {won(o.pay)}
                      {o.earn > 0 && ` · 나중에 적립 ${won(o.earn)}`}
                    </small>
                  </span>
                  <strong>{won(o.net)}</strong>
                </button>
              </li>
            ))}
          </ol>
          {!hasDiscounts && (
            <p className="detail__note">
              내 카드·페이 할인을 등록하면 더 싼 조합을 찾아 드려요.{' '}
              <button type="button" className="link" onClick={onOpenDiscounts}>
                할인수단 등록
              </button>
            </p>
          )}
          {chosen && (
            <p className="advisor__pick">
              <b>{withEarn(chosen.label)}</b>(으)로 결제하면 아메리카노 체감가 <b>{won(chosen.net)}</b>
              {base - chosen.net > 0 && ` (정가보다 ${won(base - chosen.net)} 절약)`}
              {stampValue > 0 && ` + 멤버십 적립 약 ${won(stampValue)} 가치`}
            </p>
          )}
        </>
      )}

      <p className="detail__note">
        할인 결제에서는 멤버십 적립이 빠지는 경우가 있어요. 앱 안에서 바로 결제하고 자동으로 적립하는 기능은 준비 중이에요.
      </p>
    </div>
  )
}
