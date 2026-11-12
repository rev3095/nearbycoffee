import { useState, type FormEvent } from 'react'
import { won } from '../lib/cafe'
import { withAmericano } from '../lib/estimate'
import type { CafeView, MenuItem, Temp } from '../lib/types'

const CHOICES = [1500, 2000, 2500, 3000, 3500, 4000, 4500, 5000, 5500, 6000]

const SOURCE: Partial<Record<CafeView['priceSource'], string>> = {
  brand: '브랜드 참고가',
  shared: '동네 제보',
  estimate: '블로그 추정',
  user: '내가 알려준 가격',
}

/**
 * 한 번 탭 가격 제보.
 * - 지금 보이는 가격이 맞으면 "맞아요" (같은 값을 제보 = 확인 1표)
 * - 다르면 자주 쓰는 가격 버튼 또는 직접 입력
 * 공유 DB 가 연결돼 있으면 모두에게 공유, 아니면 내 화면에만 저장.
 */
export default function QuickPrice({
  cafe,
  temp,
  shareEnabled,
  onSave,
}: {
  cafe: CafeView
  temp: Temp
  shareEnabled: boolean
  onSave: (menus: MenuItem[]) => void
}) {
  // 할인 적용 전 정가 기준으로 묻는다
  const shown = cafe.listPrice ?? cafe.americano
  const [mode, setMode] = useState<'ask' | 'pick' | 'done'>(shown != null ? 'ask' : 'pick')
  const [custom, setCustom] = useState('')
  const label = temp === 'ice' ? 'ICE' : 'HOT'

  const submit = (price: number) => {
    onSave(withAmericano(cafe, temp, price))
    setMode('done')
  }
  const onCustom = (e: FormEvent) => {
    e.preventDefault()
    const n = Number(custom.replace(/[^\d]/g, ''))
    if (n >= 500 && n <= 30000) submit(Math.round(n / 100) * 100)
  }

  if (cafe.id.startsWith('s:')) return null

  return (
    <div className="card detail__block quick" data-chunk="quick-price">
      {mode === 'done' ? (
        <p className="quick__done">
          고마워요! {shareEnabled ? '동네 사람들에게도 공유됐어요.' : '내 화면에 저장했어요. (공유 DB 연결 후 모두에게 보여요)'}
        </p>
      ) : mode === 'ask' && shown != null ? (
        <>
          <p className="quick__q">
            아메리카노 {label} <b>{won(shown)}</b>
            {SOURCE[cafe.priceSource] && <small> · {SOURCE[cafe.priceSource]}</small>} 맞나요?
          </p>
          <div className="quick__row">
            <button type="button" className="btn" onClick={() => submit(shown)}>
              맞아요
            </button>
            <button type="button" className="btn btn--ghost" onClick={() => setMode('pick')}>
              달라요
            </button>
          </div>
        </>
      ) : (
        <>
          <p className="quick__q">아메리카노 {label} 얼마였어요?</p>
          <div className="quick__chips">
            {CHOICES.map((p) => (
              <button key={p} type="button" className="chip" onClick={() => submit(p)}>
                {p.toLocaleString('ko-KR')}
              </button>
            ))}
          </div>
          <form className="quick__custom" onSubmit={onCustom}>
            <input
              value={custom}
              onChange={(e) => setCustom(e.target.value)}
              inputMode="numeric"
              placeholder="직접 입력 (원)"
              aria-label="아메리카노 가격 직접 입력"
            />
            <button type="submit" className="btn btn--ghost" disabled={!custom.trim()}>
              알려주기
            </button>
          </form>
        </>
      )}
    </div>
  )
}
