import { chunkIdOf, type ChunkStyle, type Inspect, type LayerNode } from '../design/types'
import { ColorInput, NumberInput, Row, SelectOrText, Toggle } from './Fields'
import { FONT_PRESETS, SHADOW_PRESETS } from './meta'

const KIND_LABEL: Record<string, string> = {
  chunk: '구역',
  frame: '프레임',
  text: '텍스트',
  button: '버튼',
  input: '입력',
  image: '이미지',
}

const num = (v: string | undefined) => {
  const n = parseFloat(v ?? '')
  return Number.isFinite(n) ? Math.round(n * 100) / 100 : undefined
}
const color = (v: string | undefined) => (!v || v === 'rgba(0, 0, 0, 0)' ? undefined : v)

type Props = {
  path: string
  node: LayerNode | undefined
  parent: LayerNode | undefined
  info: Inspect | null
  style: ChunkStyle
  /** 덮어쓴 문구 */
  text: string | undefined
  textEditable: boolean
  inDom: boolean
  onStyle: (patch: Partial<ChunkStyle>, key: string) => void
  onText: (v: string) => void
  onClearAll: () => void
  onSelect: (path: string) => void
}

export function NodeInspector({ path, node, parent, info, style: s, text, textEditable, inDom, onStyle, onText, onClearAll, onSelect }: Props) {
  const c = info?.path === path ? info.computed : {}
  const set = <K extends keyof ChunkStyle>(k: K) => (v: ChunkStyle[K]) => onStyle({ [k]: v } as Partial<ChunkStyle>, k)
  const clear = (k: keyof ChunkStyle) => (s[k] !== undefined ? () => onStyle({ [k]: undefined }, k) : undefined)
  const fontSize = num(c['font-size'])
  const lh = c['line-height']
  const lineHeight = lh && lh !== 'normal' && fontSize ? Math.round((parseFloat(lh) / fontSize) * 100) / 100 : undefined
  const overrides = Object.keys(s).length + (text ? 1 : 0)
  const matches = info?.path === path ? info.matches : (node?.count ?? 1)
  const kind = node?.kind ?? (chunkIdOf(path) ? 'chunk' : 'frame')

  return (
    <>
      <header className="ed-insp__head">
        <span className="ed-kicker">
          {KIND_LABEL[kind]}
          {matches > 1 && <> · {matches}개에 같이 적용</>}
        </span>
        <h2>{node?.name ?? path}</h2>
        <code className="ed-path" title={path}>
          {path}
        </code>
        <div className="ed-insp__meta">
          {info?.path === path ? (
            <>
              <span>W {info.width}</span>
              <span>H {info.height}</span>
            </>
          ) : (
            <span>{inDom ? '불러오는 중…' : '지금 미리보기 화면에 없어요 — 나타나면 적용됩니다'}</span>
          )}
          {parent && (
            <button type="button" className="ed-link" onClick={() => onSelect(parent.path)} title="상위 레이어 (Shift+Enter)">
              ↑ {parent.name}
            </button>
          )}
        </div>
      </header>

      {textEditable && (
        <section className="ed-insp__section">
          <h3>문구</h3>
          <Row label="바꿀 문구" onClear={text ? () => onText('') : undefined}>
            <textarea
              className="ed-input ed-textarea"
              rows={2}
              value={text ?? ''}
              placeholder={(info?.path === path ? info.text : null) ?? '비워 두면 원래 문구'}
              onChange={(e) => onText(e.target.value)}
            />
          </Row>
        </section>
      )}

      <section className="ed-insp__section">
        <h3>채우기</h3>
        <Row label="배경" onClear={clear('background')}>
          <ColorInput value={s.background} placeholder={color(c['background-color']) ?? '투명'} onChange={set('background')} />
        </Row>
        <Row label="글자색" onClear={clear('color')}>
          <ColorInput value={s.color} placeholder={color(c.color)} onChange={set('color')} />
        </Row>
        <Row label="불투명도" onClear={clear('opacity')}>
          <NumberInput value={s.opacity} placeholder={num(c.opacity) ?? 1} min={0} max={1} step={0.05} unit="" onChange={set('opacity')} />
        </Row>
      </section>

      <section className="ed-insp__section">
        <h3>레이아웃</h3>
        <Row label="안쪽 여백" onClear={clear('padding')}>
          <NumberInput value={s.padding} placeholder={num(c['padding-top'])} min={0} max={64} onChange={set('padding')} />
        </Row>
        <Row label="바깥 여백" onClear={clear('margin')}>
          <NumberInput value={s.margin} placeholder={num(c['margin-top'])} min={0} max={64} onChange={set('margin')} />
        </Row>
        <Row label="간격 (gap)" onClear={clear('gap')}>
          <NumberInput value={s.gap} placeholder={num(c.gap)} min={0} max={48} onChange={set('gap')} />
        </Row>
      </section>

      <section className="ed-insp__section">
        <h3>테두리·모양</h3>
        <Row label="테두리 색" onClear={clear('borderColor')}>
          <ColorInput value={s.borderColor} placeholder={num(c['border-top-width']) ? color(c['border-top-color']) : '없음'} onChange={set('borderColor')} />
        </Row>
        <Row label="테두리 두께" onClear={clear('borderWidth')}>
          <NumberInput value={s.borderWidth} placeholder={num(c['border-top-width'])} min={0} max={8} onChange={set('borderWidth')} />
        </Row>
        <Row label="모서리" onClear={clear('radius')}>
          <NumberInput value={s.radius} placeholder={num(c['border-top-left-radius'])} min={0} max={40} onChange={set('radius')} />
        </Row>
        <Row label="그림자" onClear={clear('shadow')}>
          <SelectOrText value={s.shadow} options={SHADOW_PRESETS} allowEmpty="원래대로" placeholder={c['box-shadow'] || '예: 0 2px 8px rgba(0,0,0,.1)'} onChange={set('shadow')} />
        </Row>
      </section>

      <section className="ed-insp__section">
        <h3>글자</h3>
        <Row label="크기" onClear={clear('fontSize')}>
          <NumberInput value={s.fontSize} placeholder={fontSize} min={8} max={56} onChange={set('fontSize')} />
        </Row>
        <Row label="굵기" onClear={clear('fontWeight')}>
          <select className="ed-input" value={s.fontWeight ?? ''} onChange={(e) => set('fontWeight')(e.target.value ? Number(e.target.value) : undefined)}>
            <option value="">원래대로 ({c['font-weight'] ?? '–'})</option>
            {[300, 400, 500, 600, 700, 800, 900].map((w) => (
              <option key={w} value={w}>
                {w}
              </option>
            ))}
          </select>
        </Row>
        <Row label="서체" onClear={clear('fontFamily')}>
          <SelectOrText value={s.fontFamily} options={FONT_PRESETS} allowEmpty="원래대로" placeholder={c['font-family']} onChange={set('fontFamily')} />
        </Row>
        <Row label="줄 간격" onClear={clear('lineHeight')}>
          <NumberInput value={s.lineHeight} placeholder={lineHeight} min={0.8} max={2.4} step={0.05} unit="배" onChange={set('lineHeight')} />
        </Row>
        <Row label="자간" onClear={clear('letterSpacing')}>
          <NumberInput value={s.letterSpacing} placeholder={num(c['letter-spacing']) ?? 0} min={-3} max={6} step={0.1} onChange={set('letterSpacing')} />
        </Row>
        <Row label="정렬" onClear={clear('textAlign')}>
          <div className="ed-seg ed-seg--full">
            {(['left', 'center', 'right'] as const).map((a) => (
              <button
                key={a}
                type="button"
                className={(s.textAlign ?? (c['text-align'] === 'start' ? 'left' : c['text-align'])) === a ? (s.textAlign ? 'is-on' : 'is-ghost') : ''}
                onClick={() => set('textAlign')(s.textAlign === a ? undefined : a)}
              >
                {a === 'left' ? '왼쪽' : a === 'center' ? '가운데' : '오른쪽'}
              </button>
            ))}
          </div>
        </Row>
      </section>

      <section className="ed-insp__section">
        <h3>보이기</h3>
        <Toggle checked={!!s.hidden} onChange={(v) => set('hidden')(v || undefined)} label="이 레이어 숨기기" />
        <button type="button" className="ed-btn ed-btn--ghost ed-wide" disabled={!overrides} onClick={onClearAll}>
          이 레이어 덮어쓰기 모두 지우기{overrides ? ` (${overrides})` : ''}
        </button>
      </section>
    </>
  )
}
