import { useEffect, useState, type ReactNode } from 'react'

let ctx: CanvasRenderingContext2D | null = null
/** 아무 CSS 색 → #rrggbb (색상 피커용). 알 수 없으면 null */
export function toHex(v: string | undefined): string | null {
  if (!v) return null
  if (/^#[0-9a-f]{6}$/i.test(v)) return v.toLowerCase()
  if (/^#[0-9a-f]{3}$/i.test(v)) return ('#' + [...v.slice(1)].map((c) => c + c).join('')).toLowerCase()
  if (v.includes('var(')) return null
  ctx ??= document.createElement('canvas').getContext('2d')
  if (!ctx) return null
  ctx.fillStyle = '#010203'
  ctx.fillStyle = v
  const out = ctx.fillStyle
  if (out === '#010203' && v.toLowerCase() !== '#010203') return null
  return /^#[0-9a-f]{6}$/i.test(out) ? out : null
}

export function Row({ label, hint, children, onClear, active }: { label: string; hint?: string; children: ReactNode; onClear?: () => void; active?: boolean }) {
  return (
    <div className={`ed-row${active ? ' is-active' : ''}`}>
      <div className="ed-row__head">
        <span className="ed-row__label">{label}</span>
        {hint && <span className="ed-row__hint">{hint}</span>}
        {onClear && (
          <button type="button" className="ed-clear" onClick={onClear} title="덮어쓰기 지우기">
            되돌림
          </button>
        )}
      </div>
      <div className="ed-row__body">{children}</div>
    </div>
  )
}

/** 텍스트 입력: 입력하는 동안은 로컬 값, 바깥 값이 바뀌면 따라간다 */
function useDraft(value: string) {
  const [draft, setDraft] = useState(value)
  useEffect(() => setDraft(value), [value])
  return [draft, setDraft] as const
}

export function ColorInput({ value, placeholder, onChange }: { value: string | undefined; placeholder?: string; onChange: (v: string | undefined) => void }) {
  const [draft, setDraft] = useDraft(value ?? '')
  const hex = toHex(value) ?? toHex(placeholder) ?? '#000000'
  const empty = !value
  return (
    <div className="ed-color">
      <label className={`ed-swatch${empty ? ' is-empty' : ''}`} style={{ background: value || placeholder || 'transparent' }}>
        <input type="color" value={hex} onChange={(e) => onChange(e.target.value)} aria-label="색 고르기" />
      </label>
      <input
        className="ed-input ed-mono"
        value={draft}
        placeholder={placeholder ?? '#rrggbb'}
        spellCheck={false}
        onChange={(e) => {
          setDraft(e.target.value)
          const v = e.target.value.trim()
          if (!v) onChange(undefined)
          else if (toHex(v) || v.startsWith('var(') || v === 'transparent') onChange(v)
        }}
        onBlur={() => setDraft(value ?? '')}
      />
    </div>
  )
}

export function NumberInput({
  value,
  placeholder,
  min,
  max,
  step = 1,
  unit = 'px',
  onChange,
}: {
  value: number | undefined
  placeholder?: number
  min: number
  max: number
  step?: number
  unit?: string
  onChange: (v: number | undefined) => void
}) {
  const shown = value ?? placeholder ?? min
  return (
    <div className={`ed-number${value === undefined ? ' is-empty' : ''}`}>
      <input type="range" min={min} max={max} step={step} value={shown} onChange={(e) => onChange(Number(e.target.value))} />
      <input
        className="ed-input ed-mono"
        type="number"
        min={min}
        max={max}
        step={step}
        value={value ?? ''}
        placeholder={placeholder !== undefined ? String(placeholder) : '–'}
        onChange={(e) => onChange(e.target.value === '' ? undefined : Number(e.target.value))}
      />
      <span className="ed-unit">{unit}</span>
    </div>
  )
}

export function SelectOrText({
  value,
  options,
  placeholder,
  onChange,
  allowEmpty,
}: {
  value: string | undefined
  options: { label: string; value: string }[]
  placeholder?: string
  onChange: (v: string | undefined) => void
  allowEmpty?: string
}) {
  const known = options.some((o) => o.value === value)
  const [draft, setDraft] = useDraft(value ?? '')
  return (
    <div className="ed-stack">
      <select
        className="ed-input"
        value={value === undefined ? '' : known ? value : '__custom'}
        onChange={(e) => {
          const v = e.target.value
          if (v === '__custom') return
          onChange(v === '' ? undefined : v)
        }}
      >
        {allowEmpty !== undefined && <option value="">{allowEmpty}</option>}
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
        <option value="__custom">직접 입력…</option>
      </select>
      <input
        className="ed-input ed-mono ed-small"
        value={draft}
        placeholder={placeholder}
        spellCheck={false}
        onChange={(e) => {
          setDraft(e.target.value)
          onChange(e.target.value.trim() ? e.target.value : allowEmpty !== undefined ? undefined : value)
        }}
        onBlur={() => setDraft(value ?? '')}
      />
    </div>
  )
}

export function Toggle({ checked, onChange, label }: { checked: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <label className="ed-toggle">
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      <span className="ed-toggle__track" aria-hidden="true">
        <span className="ed-toggle__thumb" />
      </span>
      <span>{label}</span>
    </label>
  )
}
