import { won, type Analysis, type GroupStats } from '../lib/cafe'
import type { CafeView, Temp } from '../lib/types'

interface Props {
  analysis: Analysis
  cafes: CafeView[]
  temp: Temp
  selectedId: string | null
  onSelect: (id: string) => void
}

function GroupCard({ label, tone, stats, onSelect }: { label: string; tone: string; stats: GroupStats; onSelect: (id: string) => void }) {
  return (
    <div className={`group-card group-card--${tone}`}>
      <div className="group-card__label">
        <i className={`dot dot--${tone}`} />
        {label} <small>{stats.count}곳</small>
      </div>
      {stats.min ? (
        <>
          <button type="button" className="group-card__min" onClick={() => onSelect(stats.min!.id)}>
            <strong>{won(stats.min.americano)}</strong>
            <span>{stats.min.name}</span>
          </button>
          <div className="group-card__avg">평균 {won(stats.avg)}</div>
        </>
      ) : (
        <div className="group-card__empty">{stats.count ? '등록된 가격 없음' : '주변에 없음'}</div>
      )}
    </div>
  )
}

function insight(a: Analysis): string | null {
  const f = a.franchise.min?.americano
  const l = a.local.min?.americano
  if (f == null || l == null) return null
  if (f === l) return '프랜차이즈와 로컬 최저가가 같아요.'
  const gap = won(Math.abs(f - l))
  return l < f ? `로컬 최저가가 프랜차이즈보다 ${gap} 저렴해요.` : `프랜차이즈 최저가가 로컬보다 ${gap} 저렴해요.`
}

export default function Summary({ analysis, cafes, temp, selectedId, onSelect }: Props) {
  const { all, max } = analysis
  const min = all.min?.americano
  const priced = cafes.filter((c) => c.americano != null)
  const span = min != null && max != null && max > min ? max - min : 0
  const note = insight(analysis)

  return (
    <section className="summary card" aria-label="아메리카노 최저가 분석" data-chunk="summary">
      <header className="summary__head">
        <h2>아메리카노 최저가</h2>
        <span className="summary__meta">
          {temp === 'hot' ? 'HOT' : 'ICE'}
          {cafes.some((c) => c.listPrice != null) ? ' · 내 할인 적용' : ''} · 가격 확인 {all.priced}/{all.count}곳
        </span>
      </header>

      {all.min ? (
        <button type="button" className="summary__hero" onClick={() => onSelect(all.min!.id)}>
          <span className="summary__price">{won(min)}</span>
          <span className="summary__where">
            {all.min.name}
            <small>주변 평균 {won(all.avg)}</small>
          </span>
        </button>
      ) : (
        <p className="summary__none">아직 가격이 확인된 가게가 없어요. 가게를 눌러 가격을 등록해 보세요.</p>
      )}

      {priced.length > 1 && (
        <div className="strip" aria-label="가격 분포">
          <div className="strip__track">
            {priced.map((c) => (
              <button
                key={c.id}
                type="button"
                className={`strip__dot dot--${c.category}${c.id === selectedId ? ' is-selected' : ''}`}
                style={{ left: `${span ? ((c.americano! - min!) / span) * 100 : 50}%` }}
                title={`${c.name} ${won(c.americano)}`}
                aria-label={`${c.name} ${won(c.americano)}`}
                onClick={() => onSelect(c.id)}
              />
            ))}
          </div>
          <div className="strip__ends">
            <span>{won(min)}</span>
            <span>{won(max)}</span>
          </div>
        </div>
      )}

      <div className="summary__groups">
        <GroupCard label="프랜차이즈" tone="franchise" stats={analysis.franchise} onSelect={onSelect} />
        <GroupCard label="로컬 커피숍" tone="local" stats={analysis.local} onSelect={onSelect} />
      </div>
      {note && <p className="summary__insight">{note}</p>}
    </section>
  )
}
