import { useState, type FormEvent } from 'react'
import { BRANDS } from '../data/franchises'
import { describe, KIND_LABEL, type Discount, type DiscountKind } from '../lib/discount'
import '../renewal.css'

interface Props {
  discounts: Discount[]
  onChange: (updater: (prev: Discount[]) => Discount[]) => void
}

const KINDS = Object.keys(KIND_LABEL) as DiscountKind[]

/** 자주 쓰는 결제수단 이름. 누르면 이름과 종류만 채운다 — 할인율은 공식 안내를 보고 직접 넣는다 */
const QUICK: { name: string; kind: DiscountKind }[] = [
  { name: '토스페이', kind: 'pay' },
  { name: '네이버페이', kind: 'pay' },
  { name: '카카오페이', kind: 'pay' },
  { name: '페이코', kind: 'pay' },
  { name: '카드 할인', kind: 'card' },
  { name: '통신사 멤버십', kind: 'coupon' },
  { name: '구독 쿠폰', kind: 'subscription' },
  { name: '배달앱 픽업', kind: 'pickup' },
]

const target = (d: Discount): string =>
  d.brandIds.length === 0
    ? '모든 카페'
    : d.brandIds.map((id) => BRANDS.find((b) => b.id === id)?.name ?? id).join(', ')

function AddForm({ onAdd, onCancel }: { onAdd: (d: Discount) => void; onCancel: () => void }) {
  const [name, setName] = useState('')
  const [kind, setKind] = useState<DiscountKind>('card')
  const [unit, setUnit] = useState<Discount['unit']>('percent')
  const [value, setValue] = useState('')
  const [cap, setCap] = useState('')
  const [scope, setScope] = useState<'all' | 'brands'>('all')
  const [brandIds, setBrandIds] = useState<string[]>([])
  const [stackable, setStackable] = useState(false)
  const [later, setLater] = useState(false)

  const amount = Number(value)
  const valid = name.trim() && amount > 0 && (unit === 'won' || amount <= 100) && (scope === 'all' || brandIds.length > 0)

  const submit = (e: FormEvent) => {
    e.preventDefault()
    if (!valid) return
    onAdd({
      id: `d${Date.now().toString(36)}`,
      name: name.trim(),
      kind,
      unit,
      value: amount,
      cap: unit === 'percent' && Number(cap) > 0 ? Number(cap) : undefined,
      brandIds: scope === 'all' ? [] : brandIds,
      stackable,
      timing: later ? 'later' : 'now',
      active: true,
    })
  }

  const toggleBrand = (id: string) => setBrandIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]))

  return (
    <form className="card dform" onSubmit={submit}>
      <div className="chips" aria-label="자주 쓰는 결제수단">
        {QUICK.map((q) => (
          <button
            key={q.name}
            type="button"
            className="chip"
            aria-selected={name === q.name}
            onClick={() => {
              setName(q.name)
              setKind(q.kind)
            }}
          >
            {q.name}
          </button>
        ))}
      </div>
      <label className="dform__field">
        <span>이름</span>
        <input value={name} onChange={(e) => setName(e.target.value)} placeholder="예: ○○카드 커피 할인" maxLength={30} />
      </label>

      <div className="dform__pair">
        <label className="dform__field">
          <span>종류</span>
          <select value={kind} onChange={(e) => setKind(e.target.value as DiscountKind)}>
            {KINDS.map((k) => (
              <option key={k} value={k}>
                {KIND_LABEL[k]}
              </option>
            ))}
          </select>
        </label>
        <label className="dform__field">
          <span>할인</span>
          <span className="dform__inline">
            <input value={value} onChange={(e) => setValue(e.target.value.replace(/[^\d.]/g, ''))} inputMode="decimal" placeholder="10" />
            <select value={unit} onChange={(e) => setUnit(e.target.value as Discount['unit'])} aria-label="할인 단위">
              <option value="percent">%</option>
              <option value="won">원</option>
            </select>
          </span>
        </label>
      </div>

      {unit === 'percent' && (
        <label className="dform__field">
          <span>1회 최대 할인액 (선택)</span>
          <input value={cap} onChange={(e) => setCap(e.target.value.replace(/[^\d]/g, ''))} inputMode="numeric" placeholder="원 — 없으면 비워 두세요" />
        </label>
      )}

      <fieldset className="dform__field">
        <legend>적용 대상</legend>
        <div className="seg">
          <button type="button" aria-pressed={scope === 'all'} onClick={() => setScope('all')}>
            모든 카페
          </button>
          <button type="button" aria-pressed={scope === 'brands'} onClick={() => setScope('brands')}>
            브랜드 선택
          </button>
        </div>
        {scope === 'brands' && (
          <div className="chips dform__brands">
            {BRANDS.map((b) => (
              <button key={b.id} type="button" className="chip" aria-selected={brandIds.includes(b.id)} onClick={() => toggleBrand(b.id)}>
                {b.name}
              </button>
            ))}
          </div>
        )}
      </fieldset>

      <label className="dform__check">
        <input type="checkbox" checked={stackable} onChange={(e) => setStackable(e.target.checked)} />
        다른 할인과 함께 쓸 수 있어요 (중복 적용)
      </label>

      <label className="dform__check">
        <input type="checkbox" checked={later} onChange={(e) => setLater(e.target.checked)} />
        결제할 때 빠지지 않고 나중에 적립·캐시백으로 받아요
      </label>

      <div className="editor__actions">
        <button type="button" className="btn btn--ghost" onClick={onCancel}>
          취소
        </button>
        <button type="submit" className="btn" disabled={!valid}>
          추가
        </button>
      </div>
    </form>
  )
}

/** 내가 가진 카드·페이·구독 할인을 등록해 두면 모든 가격이 체감가로 바뀐다. */
export default function DiscountPanel({ discounts, onChange }: Props) {
  const [adding, setAdding] = useState(discounts.length === 0)

  return (
    <section className="discounts" aria-label="내 할인수단" data-chunk="discount">
      <div className="card ranking__intro">
        <h2>내 할인수단</h2>
        <p>
          갖고 있는 카드·페이·구독 할인을 등록하면 지도와 순위의 가격이 <b>실제로 내는 값(체감가)</b>으로 바뀌어요. 조건은
          카드사·페이·브랜드 공식 안내를 보고 입력해 주세요.
        </p>
      </div>

      {discounts.length > 0 && (
        <ul className="discounts__list">
          {discounts.map((d) => (
            <li key={d.id} className={`card discounts__item${d.active ? '' : ' is-off'}`}>
              <label className="discounts__toggle">
                <input
                  type="checkbox"
                  checked={d.active}
                  onChange={() => onChange((prev) => prev.map((x) => (x.id === d.id ? { ...x, active: !x.active } : x)))}
                  aria-label={`${d.name} 적용`}
                />
                <span>
                  <b>{d.name}</b>
                  <small>
                    {KIND_LABEL[d.kind]} · {describe(d)} · {target(d)} · {d.stackable ? '중복 가능' : '단독 적용'}
                    {d.timing === 'later' ? ' · 나중에 적립' : ''}
                  </small>
                </span>
              </label>
              <button type="button" className="link" onClick={() => onChange((prev) => prev.filter((x) => x.id !== d.id))}>
                삭제
              </button>
            </li>
          ))}
        </ul>
      )}

      {adding ? (
        <AddForm
          onCancel={() => setAdding(false)}
          onAdd={(d) => {
            onChange((prev) => [...prev, d])
            setAdding(false)
          }}
        />
      ) : (
        <button type="button" className="btn discounts__add" onClick={() => setAdding(true)}>
          + 할인수단 추가
        </button>
      )}

      <p className="detail__note">
        한 잔을 살 때 빠지는 금액만 계산해요. 전월 실적, 월 한도, 행사 기간, 최소 결제액은 반영되지 않으니 결제 전에 확인하세요.
        등록한 내용은 이 브라우저에만 저장돼요.
      </p>
    </section>
  )
}
