import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import fileDesign from '../design/design.json'
import type { ChunkStyle, Design, DesignMessage } from '../design/types'
import { ColorInput, NumberInput, Row, SelectOrText, Toggle, toHex } from './Fields'
import { DEVICES, FONT_PRESETS, SHADOW_PRESETS, TEXT_LABELS, TOKEN_GROUPS, tokenMeta, type DeviceId } from './meta'
import { useHistory } from './useHistory'

const DEV = import.meta.env.DEV

// 저장하면 design.json 이 바뀌어 HMR 이 오는데, 편집기는 이미 그 값을 들고 있으니 새로고침하지 않는다 (실행취소 기록 유지)
if (import.meta.hot) import.meta.hot.accept('../design/design.json', () => {})
const DRAFT_KEY = 'nearbycoffee:design-draft'
const clone = <T,>(v: T): T => JSON.parse(JSON.stringify(v))
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b)

type Selection = { kind: 'tokens'; group: string | null; focus?: string } | { kind: 'chunk'; id: string } | { kind: 'text'; key: string }

function readDraft(): Design | null {
  try {
    const raw = localStorage.getItem(DRAFT_KEY)
    return raw ? (JSON.parse(raw) as Design) : null
  } catch {
    return null
  }
}

function isDesign(v: unknown): v is Design {
  const d = v as Design
  return !!d && typeof d === 'object' && typeof d.tokens === 'object' && typeof d.chunks === 'object' && typeof d.texts === 'object'
}

export default function Editor() {
  const [saved, setSaved] = useState<Design>(() => clone(fileDesign as Design))
  const h = useHistory<Design>(saved)
  const design = h.value
  const dirty = !same(design, saved)

  const [sel, setSel] = useState<Selection>({ kind: 'tokens', group: null })
  const [device, setDevice] = useState<DeviceId>('mobile')
  const [zoom, setZoom] = useState<'fit' | number>('fit')
  const [selectMode, setSelectMode] = useState(true)
  const [present, setPresent] = useState<{ chunks: string[]; texts: Record<string, string> }>({ chunks: [], texts: {} })
  const [query, setQuery] = useState('')
  const [toast, setToast] = useState<{ text: string; tone?: 'ok' | 'err' } | null>(null)
  const [draft, setDraft] = useState<Design | null>(() => {
    const d = readDraft()
    return d && !same(d, fileDesign) ? d : null
  })
  const [modal, setModal] = useState<null | { title: string; body: string; busy?: boolean }>(null)
  const [frameKey, setFrameKey] = useState(0)

  const frame = useRef<HTMLIFrameElement>(null)
  const canvas = useRef<HTMLDivElement>(null)
  const [canvasSize, setCanvasSize] = useState({ w: 800, h: 600 })

  const say = useCallback((text: string, tone?: 'ok' | 'err') => {
    setToast({ text, tone })
    window.setTimeout(() => setToast((t) => (t?.text === text ? null : t)), 3200)
  }, [])

  /* ── 미리보기와 통신 ── */
  const send = useCallback((msg: DesignMessage) => frame.current?.contentWindow?.postMessage(msg, location.origin), [])
  const designRef = useRef(design)
  const selectModeRef = useRef(selectMode)
  const selRef = useRef(sel)
  useLayoutEffect(() => {
    designRef.current = design
    selectModeRef.current = selectMode
    selRef.current = sel
  })

  useEffect(() => send({ type: 'design:update', design }), [design, send])
  useEffect(() => send({ type: 'design:mode', select: selectMode }), [selectMode, send])
  useEffect(() => send({ type: 'design:highlight', chunkId: sel.kind === 'chunk' ? sel.id : null }), [sel, send])

  useEffect(() => {
    const onMsg = (e: MessageEvent<DesignMessage>) => {
      if (e.origin !== location.origin || e.source !== frame.current?.contentWindow) return
      const m = e.data
      if (m?.type === 'design:ready') {
        send({ type: 'design:update', design: designRef.current })
        send({ type: 'design:mode', select: selectModeRef.current })
        send({ type: 'design:highlight', chunkId: selRef.current.kind === 'chunk' ? selRef.current.id : null })
      } else if (m?.type === 'design:select') {
        setSel({ kind: 'chunk', id: m.chunkId })
      } else if (m?.type === 'design:present') {
        setPresent({ chunks: m.chunks, texts: m.texts })
      }
    }
    window.addEventListener('message', onMsg)
    return () => window.removeEventListener('message', onMsg)
  }, [send])

  /* ── 임시 저장(브라우저) ── */
  useEffect(() => {
    try {
      if (same(design, saved)) localStorage.removeItem(DRAFT_KEY)
      else localStorage.setItem(DRAFT_KEY, JSON.stringify(design))
    } catch {
      /* 저장소 막힘 — 무시 */
    }
  }, [design, saved])

  /* ── 캔버스 크기 ── */
  useEffect(() => {
    const el = canvas.current
    if (!el) return
    const ro = new ResizeObserver(([e]) => setCanvasSize({ w: e.contentRect.width, h: e.contentRect.height }))
    ro.observe(el)
    return () => ro.disconnect()
  }, [])
  const dev = DEVICES[device]
  const fitScale = Math.min(1, (canvasSize.w - 56) / dev.w, (canvasSize.h - 72) / dev.h)
  const scale = zoom === 'fit' ? Math.max(0.2, fitScale) : zoom

  /* ── 편집 동작 ── */
  const setToken = (key: string, v: string | undefined) =>
    h.set((d) => {
      const tokens = { ...d.tokens }
      if (v === undefined) {
        const orig = (saved.tokens[key] ?? (fileDesign as Design).tokens[key]) as string | undefined
        if (orig === undefined) delete tokens[key]
        else tokens[key] = orig
      } else tokens[key] = v
      return { ...d, tokens }
    }, `token:${key}`)

  const setChunk = (id: string, patch: Partial<ChunkStyle>, key: string) =>
    h.set((d) => {
      const prev = d.chunks[id] ?? { label: id, style: {} }
      const style: ChunkStyle = { ...prev.style, ...patch }
      for (const k of Object.keys(style) as (keyof ChunkStyle)[]) if (style[k] === undefined || style[k] === false) delete style[k]
      return { ...d, chunks: { ...d.chunks, [id]: { ...prev, style } } }
    }, `chunk:${id}:${key}`)

  const setText = (key: string, v: string) =>
    h.set((d) => {
      const texts = { ...d.texts }
      if (v) texts[key] = v
      else delete texts[key]
      return { ...d, texts }
    }, `text:${key}`)

  /* ── 상단 버튼 ── */
  const save = useCallback(async () => {
    if (!DEV) return
    try {
      const res = await fetch('/__design/save', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(designRef.current) })
      const j = await res.json()
      if (!res.ok || !j.ok) throw new Error(j.error ?? res.statusText)
      setSaved(clone(designRef.current))
      say('저장했어요 — src/design/design.json 이 바뀌어 사이트에 바로 반영됩니다', 'ok')
    } catch (e) {
      say(`저장 실패: ${String(e)}`, 'err')
    }
  }, [say])

  const deploy = async () => {
    if (!DEV) return
    if (dirty) return say('먼저 저장하세요 — 저장된 design.json 만 배포됩니다', 'err')
    const ok = window.confirm('지금 저장된 디자인으로 프로덕션(nearbycoffee.vercel.app)에 배포할까요?\n\nnpm run build && npx vercel deploy --prod --yes 를 실행합니다.')
    if (!ok) return
    setModal({ title: '배포 중…', body: 'npm run build && npx vercel deploy --prod --yes\n\n(1~3분 걸려요)', busy: true })
    try {
      const res = await fetch('/__design/deploy', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ confirm: true }) })
      const j = await res.json()
      setModal({ title: j.ok ? '배포 완료' : '배포 실패', body: (j.url ? `주소: ${j.url}\n\n` : '') + (j.log ?? j.error ?? '') })
    } catch (e) {
      setModal({ title: '배포 실패', body: String(e) })
    }
  }

  const exportJson = () => {
    const blob = new Blob([JSON.stringify(design, null, 2) + '\n'], { type: 'application/json' })
    const a = document.createElement('a')
    a.href = URL.createObjectURL(blob)
    a.download = 'design.json'
    a.click()
    setTimeout(() => URL.revokeObjectURL(a.href), 1000)
  }

  const importJson = async (file: File) => {
    try {
      const v = JSON.parse(await file.text())
      if (!isDesign(v)) throw new Error('tokens / chunks / texts 가 있는 design.json 이 아니에요')
      h.set({ ...v, version: v.version ?? 1 })
      say('가져왔어요 (아직 저장 전)', 'ok')
    } catch (e) {
      say(`가져오기 실패: ${String(e)}`, 'err')
    }
  }

  const reset = () => {
    if (!dirty) return say('바뀐 게 없어요')
    h.set(clone(saved))
    say('마지막 저장 상태로 되돌렸어요 (실행취소 가능)')
  }

  /* ── 단축키 ── */
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const mod = e.ctrlKey || e.metaKey
      const typing = e.target instanceof HTMLElement && /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)
      if (mod && e.key.toLowerCase() === 's') {
        e.preventDefault()
        if (DEV) save()
        else exportJsonRef.current()
      } else if (mod && e.key.toLowerCase() === 'z' && !typing) {
        e.preventDefault()
        if (e.shiftKey) h.redo()
        else h.undo()
      } else if (mod && e.key.toLowerCase() === 'y' && !typing) {
        e.preventDefault()
        h.redo()
      } else if (!mod && !typing && e.key.toLowerCase() === 'v') setSelectMode((s) => !s)
      else if (!typing && e.key === 'Escape') setSel({ kind: 'tokens', group: null })
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [h, save])
  const exportJsonRef = useRef(exportJson)
  useLayoutEffect(() => {
    exportJsonRef.current = exportJson
  })

  /* ── 저장 안 하고 떠나기 경고 ── */
  useEffect(() => {
    const warn = (e: BeforeUnloadEvent) => {
      if (dirty) e.preventDefault()
    }
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [dirty])

  /* ── 레이어 목록 ── */
  const q = query.trim().toLowerCase()
  const match = (...s: string[]) => !q || s.some((x) => x.toLowerCase().includes(q))
  const chunkIds = useMemo(() => [...new Set([...Object.keys(design.chunks), ...present.chunks])], [design.chunks, present.chunks])
  const textKeys = useMemo(() => [...new Set([...Object.keys(TEXT_LABELS), ...Object.keys(design.texts), ...Object.keys(present.texts)])], [design.texts, present.texts])
  const extraTokens = Object.keys(design.tokens).filter((k) => tokenMeta(k).group === 'etc')

  const tokenField = (key: string) => {
    const m = tokenMeta(key)
    const v = design.tokens[key]
    const changed = v !== saved.tokens[key]
    const active = sel.kind === 'tokens' && sel.focus === key
    const onClear = changed ? () => setToken(key, undefined) : undefined
    if (m.kind === 'color')
      return (
        <Row key={key} label={m.label} hint={key} onClear={onClear} active={active}>
          <ColorInput value={v} onChange={(x) => x && setToken(key, x)} />
        </Row>
      )
    if (m.kind === 'length')
      return (
        <Row key={key} label={m.label} hint={key} onClear={onClear} active={active}>
          <NumberInput value={parseFloat(v) || 0} min={0} max={32} onChange={(x) => setToken(key, `${x ?? 0}px`)} />
        </Row>
      )
    if (m.kind === 'shadow')
      return (
        <Row key={key} label={m.label} hint={key} onClear={onClear} active={active}>
          <SelectOrText value={v} options={SHADOW_PRESETS} onChange={(x) => x && setToken(key, x)} />
        </Row>
      )
    return (
      <Row key={key} label={m.label} hint={key} onClear={onClear} active={active}>
        <SelectOrText value={v} options={FONT_PRESETS} onChange={(x) => x && setToken(key, x)} />
        <div className="ed-fontpreview" style={{ fontFamily: v }}>
          우리동네커피 아메리카노 2,500원
        </div>
      </Row>
    )
  }

  /* ── 인스펙터 ── */
  let inspector: ReactNode
  if (sel.kind === 'tokens') {
    const groups = sel.group ? TOKEN_GROUPS.filter((g) => g.id === sel.group) : TOKEN_GROUPS
    inspector = (
      <>
        <header className="ed-insp__head">
          <span className="ed-kicker">디자인 토큰</span>
          <h2>{sel.group ? groups[0]?.label : '전체 토큰'}</h2>
          <p>앱 전체에서 쓰는 색·모양·서체. 바꾸면 모든 화면에 퍼집니다.</p>
        </header>
        {groups.map((g) => (
          <section key={g.id} className="ed-insp__section">
            {!sel.group && <h3>{g.label}</h3>}
            {g.tokens.map((t) => tokenField(t.key))}
          </section>
        ))}
        {!sel.group && extraTokens.length > 0 && (
          <section className="ed-insp__section">
            <h3>기타</h3>
            {extraTokens.map(tokenField)}
          </section>
        )}
      </>
    )
  } else if (sel.kind === 'chunk') {
    const id = sel.id
    const chunk = design.chunks[id] ?? { label: id, style: {} }
    const s = chunk.style
    const inDom = present.chunks.includes(id)
    const set = (k: keyof ChunkStyle) => (v: ChunkStyle[typeof k]) => setChunk(id, { [k]: v }, k)
    const clear = (k: keyof ChunkStyle) => (s[k] !== undefined ? () => setChunk(id, { [k]: undefined }, k) : undefined)
    inspector = (
      <>
        <header className="ed-insp__head">
          <span className="ed-kicker">구역 · {id}</span>
          <h2>{chunk.label}</h2>
          <p>{inDom ? '미리보기에서 이 구역만 덮어씁니다. 비워 두면 원래 디자인 그대로.' : '지금 미리보기 화면에는 이 구역이 없어요. 설정은 저장되고, 구역이 나타나면 적용됩니다.'}</p>
        </header>
        <section className="ed-insp__section">
          <h3>채우기</h3>
          <Row label="배경" onClear={clear('background')}>
            <ColorInput value={s.background} placeholder="원래대로" onChange={set('background')} />
          </Row>
          <Row label="글자색" onClear={clear('color')}>
            <ColorInput value={s.color} placeholder="원래대로" onChange={set('color')} />
          </Row>
          <Row label="불투명도" onClear={clear('opacity')}>
            <NumberInput value={s.opacity} placeholder={1} min={0} max={1} step={0.05} unit="" onChange={set('opacity')} />
          </Row>
        </section>
        <section className="ed-insp__section">
          <h3>테두리·모양</h3>
          <Row label="테두리 색" onClear={clear('borderColor')}>
            <ColorInput value={s.borderColor} placeholder="원래대로" onChange={set('borderColor')} />
          </Row>
          <Row label="테두리 두께" onClear={clear('borderWidth')}>
            <NumberInput value={s.borderWidth} min={0} max={8} onChange={set('borderWidth')} />
          </Row>
          <Row label="모서리" onClear={clear('radius')}>
            <NumberInput value={s.radius} min={0} max={40} onChange={set('radius')} />
          </Row>
          <Row label="안쪽 여백" onClear={clear('padding')}>
            <NumberInput value={s.padding} min={0} max={64} onChange={set('padding')} />
          </Row>
          <Row label="그림자" onClear={clear('shadow')}>
            <SelectOrText value={s.shadow} options={SHADOW_PRESETS} allowEmpty="원래대로" placeholder="예: 0 2px 8px rgba(0,0,0,.1)" onChange={set('shadow')} />
          </Row>
        </section>
        <section className="ed-insp__section">
          <h3>글자</h3>
          <Row label="크기" onClear={clear('fontSize')}>
            <NumberInput value={s.fontSize} placeholder={15} min={10} max={48} onChange={set('fontSize')} />
          </Row>
          <Row label="굵기" onClear={clear('fontWeight')}>
            <select className="ed-input" value={s.fontWeight ?? ''} onChange={(e) => set('fontWeight')(e.target.value ? Number(e.target.value) : undefined)}>
              <option value="">원래대로</option>
              {[300, 400, 500, 600, 700, 800, 900].map((w) => (
                <option key={w} value={w}>
                  {w}
                </option>
              ))}
            </select>
          </Row>
          <Row label="서체" onClear={clear('fontFamily')}>
            <SelectOrText value={s.fontFamily} options={FONT_PRESETS} allowEmpty="원래대로" onChange={set('fontFamily')} />
          </Row>
        </section>
        <section className="ed-insp__section">
          <h3>보이기</h3>
          <Toggle checked={!!s.hidden} onChange={(v) => set('hidden')(v)} label="이 구역 숨기기" />
          <button type="button" className="ed-btn ed-btn--ghost ed-wide" disabled={!Object.keys(s).length} onClick={() => h.set((d) => ({ ...d, chunks: { ...d.chunks, [id]: { ...chunk, style: {} } } }))}>
            이 구역 덮어쓰기 모두 지우기
          </button>
        </section>
      </>
    )
  } else {
    const key = sel.key
    const original = present.texts[key]
    inspector = (
      <>
        <header className="ed-insp__head">
          <span className="ed-kicker">문구 · {key}</span>
          <h2>{TEXT_LABELS[key] ?? key}</h2>
          <p>{original !== undefined ? `원래 문구: “${original}”` : '지금 미리보기 화면에는 이 문구가 없어요.'}</p>
        </header>
        <section className="ed-insp__section">
          <Row label="바꿀 문구" onClear={design.texts[key] ? () => setText(key, '') : undefined}>
            <textarea className="ed-input ed-textarea" rows={3} value={design.texts[key] ?? ''} placeholder={original ?? '비워 두면 원래 문구'} onChange={(e) => setText(key, e.target.value)} />
          </Row>
        </section>
      </>
    )
  }

  const changedCount = useMemo(() => {
    let n = 0
    for (const k of new Set([...Object.keys(design.tokens), ...Object.keys(saved.tokens)])) if (design.tokens[k] !== saved.tokens[k]) n++
    for (const k of new Set([...Object.keys(design.chunks), ...Object.keys(saved.chunks)])) if (!same(design.chunks[k]?.style ?? {}, saved.chunks[k]?.style ?? {})) n++
    for (const k of new Set([...Object.keys(design.texts), ...Object.keys(saved.texts)])) if (design.texts[k] !== saved.texts[k]) n++
    return n
  }, [design, saved])

  const fileInput = useRef<HTMLInputElement>(null)

  return (
    <div className="ed">
      {/* ───── 상단 바 ───── */}
      <header className="ed-top">
        <div className="ed-top__brand">
          <span className="ed-logo" aria-hidden="true">☕</span>
          <div>
            <strong>우리동네커피</strong>
            <span>디자인 편집기</span>
          </div>
        </div>
        <div className="ed-top__group">
          <button className="ed-btn ed-btn--icon" onClick={h.undo} disabled={!h.canUndo} title="실행취소 (Ctrl+Z)">
            ↶
          </button>
          <button className="ed-btn ed-btn--icon" onClick={h.redo} disabled={!h.canRedo} title="다시실행 (Ctrl+Shift+Z)">
            ↷
          </button>
          <button className="ed-btn ed-btn--ghost" onClick={reset} disabled={!dirty} title="마지막 저장 상태로">
            초기화
          </button>
        </div>
        <div className="ed-top__status">
          {dirty ? (
            <span className="ed-dot ed-dot--warn">저장 안 된 변경 {changedCount}개</span>
          ) : (
            <span className="ed-dot ed-dot--ok">{DEV ? '저장됨' : '배포본과 같음'}</span>
          )}
        </div>
        <div className="ed-top__group">
          <button className="ed-btn ed-btn--ghost" onClick={() => fileInput.current?.click()}>
            가져오기
          </button>
          <input
            ref={fileInput}
            type="file"
            accept="application/json,.json"
            hidden
            onChange={(e) => {
              const f = e.target.files?.[0]
              if (f) importJson(f)
              e.target.value = ''
            }}
          />
          <button className="ed-btn ed-btn--ghost" onClick={exportJson}>
            JSON 내보내기
          </button>
          {DEV ? (
            <>
              <button className="ed-btn ed-btn--primary" onClick={save} disabled={!dirty} title="Ctrl+S">
                저장
              </button>
              <button className="ed-btn ed-btn--deploy" onClick={deploy} title="npm run build && npx vercel deploy --prod">
                배포
              </button>
            </>
          ) : (
            <button
              className="ed-btn ed-btn--primary"
              onClick={() =>
                setModal({
                  title: '배포본에서는 저장할 수 없어요',
                  body: '이 편집기는 배포된 사이트에서 미리보기만 됩니다.\n\n1. [JSON 내보내기] 로 design.json 을 받으세요.\n2. 프로젝트의 src/design/design.json 에 덮어쓰세요.\n3. 로컬에서 npm run dev → /editor.html 로 확인하고 저장·배포하세요.',
                })
              }
            >
              저장 방법
            </button>
          )}
        </div>
      </header>

      {draft && (
        <div className="ed-banner">
          <span>저장하지 않은 이전 작업이 이 브라우저에 남아 있어요.</span>
          <button
            className="ed-btn ed-btn--primary"
            onClick={() => {
              h.set(draft)
              setDraft(null)
            }}
          >
            불러오기
          </button>
          <button
            className="ed-btn ed-btn--ghost"
            onClick={() => {
              setDraft(null)
              try {
                localStorage.removeItem(DRAFT_KEY)
              } catch {
                /* 무시 */
              }
            }}
          >
            버리기
          </button>
        </div>
      )}

      <div className="ed-main">
        {/* ───── 왼쪽: 레이어 ───── */}
        <aside className="ed-layers">
          <div className="ed-search">
            <input className="ed-input" placeholder="레이어 검색" value={query} onChange={(e) => setQuery(e.target.value)} />
          </div>
          <div className="ed-layers__scroll">
            <h3 className="ed-layers__title">
              <button className={sel.kind === 'tokens' && !sel.group ? 'is-sel' : ''} onClick={() => setSel({ kind: 'tokens', group: null })}>
                토큰
              </button>
            </h3>
            {TOKEN_GROUPS.map((g) => {
              const items = g.tokens.filter((t) => match(t.label, t.key, g.label))
              if (!items.length) return null
              return (
                <div key={g.id} className="ed-layer-group">
                  <button className={`ed-layer ed-layer--group${sel.kind === 'tokens' && sel.group === g.id && !sel.focus ? ' is-sel' : ''}`} onClick={() => setSel({ kind: 'tokens', group: g.id })}>
                    <span className="ed-layer__icon">▾</span>
                    {g.label}
                  </button>
                  {items.map((t) => {
                    const v = design.tokens[t.key]
                    return (
                      <button
                        key={t.key}
                        className={`ed-layer ed-layer--child${sel.kind === 'tokens' && sel.focus === t.key ? ' is-sel' : ''}`}
                        onClick={() => setSel({ kind: 'tokens', group: g.id, focus: t.key })}
                      >
                        {t.kind === 'color' ? (
                          <span className="ed-chip" style={{ background: toHex(v) ?? v }} />
                        ) : (
                          <span className="ed-layer__icon">{t.kind === 'font' ? 'Aa' : t.kind === 'length' ? '◰' : '◫'}</span>
                        )}
                        <span className="ed-layer__name">{t.label}</span>
                        {v !== saved.tokens[t.key] && <span className="ed-mod" title="저장 안 된 변경" />}
                      </button>
                    )
                  })}
                </div>
              )
            })}

            <h3 className="ed-layers__title">구역</h3>
            {chunkIds
              .filter((id) => match(id, design.chunks[id]?.label ?? ''))
              .map((id) => {
                const inDom = present.chunks.includes(id)
                const c = design.chunks[id]
                const n = Object.keys(c?.style ?? {}).length
                return (
                  <button
                    key={id}
                    className={`ed-layer${sel.kind === 'chunk' && sel.id === id ? ' is-sel' : ''}${inDom ? '' : ' is-absent'}`}
                    onClick={() => setSel({ kind: 'chunk', id })}
                    title={inDom ? id : `${id} — 지금 미리보기에 없음`}
                  >
                    <span className="ed-layer__icon">{c?.style.hidden ? '◌' : '▭'}</span>
                    <span className="ed-layer__name">{c?.label ?? id}</span>
                    <span className="ed-layer__meta">{n ? `${n}` : ''}</span>
                    {!same(c?.style ?? {}, saved.chunks[id]?.style ?? {}) && <span className="ed-mod" />}
                  </button>
                )
              })}

            <h3 className="ed-layers__title">문구</h3>
            {textKeys
              .filter((k) => match(k, TEXT_LABELS[k] ?? '', present.texts[k] ?? ''))
              .map((k) => (
                <button
                  key={k}
                  className={`ed-layer${sel.kind === 'text' && sel.key === k ? ' is-sel' : ''}${present.texts[k] !== undefined ? '' : ' is-absent'}`}
                  onClick={() => setSel({ kind: 'text', key: k })}
                >
                  <span className="ed-layer__icon">T</span>
                  <span className="ed-layer__name">{TEXT_LABELS[k] ?? k}</span>
                  {design.texts[k] !== saved.texts[k] && <span className="ed-mod" />}
                </button>
              ))}
          </div>
          <p className="ed-layers__foot">회색 = 지금 미리보기 화면에 없는 레이어</p>
        </aside>

        {/* ───── 가운데: 캔버스 ───── */}
        <section className="ed-stage">
          <div className="ed-stage__bar">
            <div className="ed-seg" role="group" aria-label="기기">
              {(Object.keys(DEVICES) as DeviceId[]).map((d) => (
                <button key={d} className={device === d ? 'is-on' : ''} onClick={() => setDevice(d)}>
                  {DEVICES[d].label}
                  <small>
                    {DEVICES[d].w}×{DEVICES[d].h}
                  </small>
                </button>
              ))}
            </div>
            <div className="ed-seg" role="group" aria-label="모드">
              <button className={selectMode ? 'is-on' : ''} onClick={() => setSelectMode(true)} title="클릭으로 구역 선택 (V)">
                선택
              </button>
              <button className={!selectMode ? 'is-on' : ''} onClick={() => setSelectMode(false)} title="앱을 실제처럼 조작 (V)">
                조작
              </button>
            </div>
            <select className="ed-input ed-zoom" value={String(zoom)} onChange={(e) => setZoom(e.target.value === 'fit' ? 'fit' : Number(e.target.value))}>
              <option value="fit">맞춤 ({Math.round(Math.max(0.2, fitScale) * 100)}%)</option>
              {[0.5, 0.75, 1, 1.25].map((z) => (
                <option key={z} value={z}>
                  {z * 100}%
                </option>
              ))}
            </select>
            <button className="ed-btn ed-btn--icon" title="미리보기 새로고침" onClick={() => setFrameKey((k) => k + 1)}>
              ⟳
            </button>
          </div>
          <div className="ed-canvas" ref={canvas}>
            <div className="ed-device" style={{ width: dev.w * scale, height: dev.h * scale }}>
              <div className="ed-device__label">
                {dev.label} · {dev.w}×{dev.h} · {Math.round(scale * 100)}%
              </div>
              <iframe
                key={frameKey}
                ref={frame}
                title="미리보기"
                src="/?editor=1"
                style={{ width: dev.w, height: dev.h, transform: `scale(${scale})` }}
              />
            </div>
          </div>
        </section>

        {/* ───── 오른쪽: 인스펙터 ───── */}
        <aside className="ed-insp">{inspector}</aside>
      </div>

      {toast && <div className={`ed-toast${toast.tone ? ` is-${toast.tone}` : ''}`}>{toast.text}</div>}
      {modal && (
        <div className="ed-modal" role="dialog" aria-modal="true" onClick={() => !modal.busy && setModal(null)}>
          <div className="ed-modal__card" onClick={(e) => e.stopPropagation()}>
            <h2>{modal.title}</h2>
            <pre>{modal.body}</pre>
            {!modal.busy && (
              <button className="ed-btn ed-btn--primary" onClick={() => setModal(null)}>
                닫기
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
