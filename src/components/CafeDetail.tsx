import { useState, type FormEvent } from 'react'
import { brandById, PRICE_TABLE_AS_OF } from '../data/franchises'
import { formatDistance } from '../lib/cafe'
import type { LocalBenefits } from '../data/benefits'
import type { Discount } from '../lib/discount'
import type { CafeView, MenuItem, MenuTag, Review, Temp } from '../lib/types'
import BrandNews from './BrandNews'
import CafeBuzz from './CafeBuzz'
import MenuBoard, { TAG_LABEL } from './MenuBoard'
import PayAdvisor from './PayAdvisor'
import QuickPrice from './QuickPrice'
import NaverReviews from './NaverReviews'
import { Rating } from './CafeList'

interface Props {
  cafe: CafeView
  temp: Temp
  discounts: Discount[]
  localBenefits: LocalBenefits
  onToggleLocalBenefit: (key: keyof LocalBenefits) => void
  onOpenDiscounts: () => void
  reviewsLoading: boolean
  onBack: () => void
  onSavePrices: (menus: MenuItem[]) => void
  onResetPrices: () => void
  onAddReview: (review: Review) => void
  /** 공유 DB 연결 여부 (한 번 탭 제보 안내 문구용) */
  shareEnabled?: boolean
}

interface Row {
  name: string
  hot: string
  ice: string
  ml: string
  tag: MenuTag | ''
}

const toRows = (menus: MenuItem[]): Row[] =>
  (menus.length ? menus : [{ name: '아메리카노' } as MenuItem]).map((m) => ({
    name: m.name,
    hot: m.hot?.toString() ?? '',
    ice: m.ice?.toString() ?? '',
    ml: m.ml?.toString() ?? '',
    tag: m.tags?.[0] ?? '',
  }))

const toPrice = (s: string): number | undefined => {
  const n = Number(s.replace(/[^\d]/g, ''))
  return n > 0 ? n : undefined
}

const SOURCE_NOTE: Record<CafeView['priceSource'], string> = {
  brand: `${PRICE_TABLE_AS_OF} · 매장에 따라 다를 수 있어요`,
  user: '내가 등록한 가격 · 다른 사람에게도 공유돼요',
  shared: '동네 사람들이 제보한 가격(최근 180일 중앙값)',
  estimate: '블로그 추정가 · 확정 가격이 아니에요. 맞는지 알려 주세요',
  sample: '데모용 가상 가격',
  none: '아직 등록된 가격이 없어요',
}

function PriceEditor({ cafe, onSave, onCancel }: { cafe: CafeView; onSave: (m: MenuItem[]) => void; onCancel: () => void }) {
  const [rows, setRows] = useState<Row[]>(() => toRows(cafe.menus))
  const patch = (i: number, part: Partial<Row>) => setRows((prev) => prev.map((r, j) => (j === i ? { ...r, ...part } : r)))

  const submit = (e: FormEvent) => {
    e.preventDefault()
    const menus = rows
      .map((r) => ({ name: r.name.trim(), hot: toPrice(r.hot), ice: toPrice(r.ice), ml: toPrice(r.ml), tags: r.tag ? [r.tag] : undefined }))
      .filter((m) => m.name && (m.hot != null || m.ice != null))
    onSave(menus)
  }

  return (
    <form className="editor" onSubmit={submit}>
      <div className="editor__head">
        <span>메뉴</span>
        <span>HOT</span>
        <span>ICE</span>
        <span>ml</span>
        <span>태그</span>
      </div>
      {rows.map((r, i) => (
        <div className="editor__row" key={i}>
          <input value={r.name} onChange={(e) => patch(i, { name: e.target.value })} placeholder="메뉴 이름" aria-label="메뉴 이름" />
          <input value={r.hot} onChange={(e) => patch(i, { hot: e.target.value })} inputMode="numeric" placeholder="원" aria-label="HOT 가격" />
          <input value={r.ice} onChange={(e) => patch(i, { ice: e.target.value })} inputMode="numeric" placeholder="원" aria-label="ICE 가격" />
          <input value={r.ml} onChange={(e) => patch(i, { ml: e.target.value })} inputMode="numeric" placeholder="ml" aria-label="용량" />
          <select value={r.tag} onChange={(e) => patch(i, { tag: e.target.value as Row['tag'] })} aria-label="태그">
            <option value="">없음</option>
            {(Object.keys(TAG_LABEL) as MenuTag[]).map((t) => (
              <option key={t} value={t}>
                {TAG_LABEL[t]}
              </option>
            ))}
          </select>
        </div>
      ))}
      <button type="button" className="link" onClick={() => setRows((p) => [...p, { name: '', hot: '', ice: '', ml: '', tag: '' }])}>
        + 메뉴 추가
      </button>
      <div className="editor__actions">
        <button type="button" className="btn btn--ghost" onClick={onCancel}>
          취소
        </button>
        <button type="submit" className="btn">
          저장
        </button>
      </div>
    </form>
  )
}

function ReviewForm({ onAdd }: { onAdd: (r: Review) => void }) {
  const [rating, setRating] = useState(5)
  const [text, setText] = useState('')

  const submit = (e: FormEvent) => {
    e.preventDefault()
    if (!text.trim()) return
    onAdd({ author: '나', rating, text: text.trim(), when: new Date().toLocaleDateString('ko-KR'), source: 'user' })
    setText('')
  }

  return (
    <form className="review-form" onSubmit={submit}>
      <div className="stars" role="radiogroup" aria-label="별점">
        {[1, 2, 3, 4, 5].map((n) => (
          <button
            key={n}
            type="button"
            role="radio"
            aria-checked={rating === n}
            aria-label={`${n}점`}
            className={n <= rating ? 'is-on' : ''}
            onClick={() => setRating(n)}
          >
            ★
          </button>
        ))}
      </div>
      <textarea value={text} onChange={(e) => setText(e.target.value)} placeholder="맛, 분위기, 가격은 어땠나요?" rows={2} aria-label="리뷰 내용" />
      <button type="submit" className="btn" disabled={!text.trim()}>
        리뷰 남기기
      </button>
    </form>
  )
}

export default function CafeDetail({
  cafe,
  temp,
  discounts,
  localBenefits,
  onToggleLocalBenefit,
  onOpenDiscounts,
  reviewsLoading,
  onBack, onSavePrices, onResetPrices, onAddReview, shareEnabled = false }: Props) {
  const [editing, setEditing] = useState(false)
  const [shared, setShared] = useState(false)
  const share = async () => {
    const url = `${location.origin}/?cafe=${encodeURIComponent(cafe.id)}`
    const text = cafe.americano != null ? `${cafe.name} 아메리카노 ${cafe.americano.toLocaleString('ko-KR')}원${cafe.ml ? ` · ${cafe.ml}ml` : ''}` : cafe.name
    try {
      if (navigator.share) await navigator.share({ title: '우리동네커피', text, url })
      else {
        await navigator.clipboard.writeText(url)
        setShared(true)
        setTimeout(() => setShared(false), 2000)
      }
    } catch {
      // 공유 창을 닫은 경우 — 아무것도 하지 않는다
    }
  }
  const naverLink = `https://map.naver.com/p/search/${encodeURIComponent(cafe.name)}`
  const brand = brandById(cafe.brandId)

  return (
    <section className="detail" aria-label={`${cafe.name} 상세`} data-chunk="cafe-detail">
      <button type="button" className="link detail__back" onClick={onBack}>
        ← 목록으로
      </button>

      <header className="detail__head">
        <span className={`badge badge--${cafe.category}`}>{cafe.category === 'franchise' ? '프랜차이즈' : '로컬 커피숍'}</span>
        <h2>{cafe.name}</h2>
        <p className="detail__meta">
          <Rating cafe={cafe} />
          <span>{formatDistance(cafe.distance)}</span>
        </p>
        {cafe.address && <p className="detail__addr">{cafe.address}</p>}
        <p className="detail__links">
          <button type="button" className="link" onClick={() => void share()}>
            {shared ? '주소를 복사했어요' : '이 가게 공유'}
          </button>
          <a href={naverLink} target="_blank" rel="noreferrer">
            네이버 지도에서 보기 ↗
          </a>
          {cafe.link && (
            <a href={cafe.link} target="_blank" rel="noreferrer">
              Google 지도에서 보기 ↗
            </a>
          )}
        </p>
      </header>


      <QuickPrice key={`${cafe.id}-${temp}`} cafe={cafe} temp={temp} shareEnabled={shareEnabled} onSave={onSavePrices} />

      <div className="card detail__block">
        <div className="detail__block-head">
          <h3>메뉴판</h3>
          {!editing && (
            <button type="button" className="link" onClick={() => setEditing(true)}>
              {cafe.menus.length ? '메뉴 수정' : '메뉴 등록'}
            </button>
          )}
        </div>

        {editing ? (
          <PriceEditor
            cafe={cafe}
            onCancel={() => setEditing(false)}
            onSave={(menus) => {
              onSavePrices(menus)
              setEditing(false)
            }}
          />
        ) : (
          <>
            {cafe.menus.length > 0 && <MenuBoard menus={cafe.menus} temp={temp} />}
            <p className="detail__note">
              {SOURCE_NOTE[cafe.priceSource]}
              {cafe.priceSource === 'shared' && cafe.sharedReports ? ` · 제보 ${cafe.sharedReports}건` : ''}
              {cafe.priceSource === 'estimate' && cafe.estimate && (
                <>
                  {` · 블로그 ${cafe.estimate.count}건${cafe.estimate.latest ? `, 최근 ${cafe.estimate.latest}` : ''} `}
                  {cafe.estimate.url && (
                    <a href={cafe.estimate.url} target="_blank" rel="noreferrer" title={cafe.estimate.title}>
                      근거 글 ↗
                    </a>
                  )}
                </>
              )}
              {cafe.priceSource === 'user' && (
                <button type="button" className="link" onClick={onResetPrices}>
                  등록한 가격 지우기
                </button>
              )}
            </p>
          </>
        )}
      </div>

      <PayAdvisor
        cafe={cafe}
        discounts={discounts}
        localBenefits={localBenefits}
        onToggleLocalBenefit={onToggleLocalBenefit}
        onOpenDiscounts={onOpenDiscounts}
      />

      {brand && <BrandNews key={brand.id} brand={brand} />}

      {!cafe.id.startsWith('s:') && <CafeBuzz name={cafe.name} address={cafe.address} />}

      <div className="card detail__block">
        <div className="detail__block-head">
          <h3>내 리뷰</h3>
          {reviewsLoading && <small>불러오는 중…</small>}
        </div>
        {cafe.reviews.length === 0 && !reviewsLoading && <p className="detail__note">아직 리뷰가 없어요. 첫 리뷰를 남겨 보세요.</p>}
        <ul className="reviews">
          {cafe.reviews.map((rv, i) => (
            <li key={i}>
              <div className="reviews__head">
                <b>{'★'.repeat(Math.round(rv.rating))}</b>
                <span>
                  {rv.author}
                  {rv.when ? ` · ${rv.when}` : ''}
                  {rv.source === 'google' ? ' · Google' : ''}
                </span>
              </div>
              <p>{rv.text}</p>
            </li>
          ))}
        </ul>
        <ReviewForm onAdd={onAddReview} />
      </div>

      {/* 데모용 가상 가게(s:)는 실제 후기가 없으므로 제외 */}
      {!cafe.id.startsWith('s:') && <NaverReviews key={cafe.id} cafe={cafe} />}
    </section>
  )
}
