import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import fileDesign from '../design/design.json'
import { chunkIdOf, chunkPath, type ChunkStyle, type Design, type DesignMessage, type Inspect, type LayerNode } from '../design/types'
import { ColorInput, NumberInput, Row, SelectOrText, toHex } from './Fields'
import { LayerTree, filterTree, trailTo } from './LayerTree'
import { DEVICES, FONT_PRESETS, SHADOW_PRESETS, TEXT_LABELS, TOKEN_GROUPS, tokenMeta, type DeviceId } from './meta'
import { NodeInspector } from './NodeInspector'
import { useHistory } from './useHistory'

const DEV = import.meta.env.DEV

// 저장하면 design.json 이 바뀌어 HMR 이 오는데, 편집기는 이미 그 값을 들고 있으니 새로고침하지 않는다 (실행취소 기록 유지)
if (import.meta.hot) import.meta.hot.accept('../design/design.json', () => {})
const DRAFT_KEY = 'nearbycoffee:design-draft'
const clone = <T,>(v: T): T => JSON.parse(JSON.stringify(v))
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b)

type Selection = { kind: 'tokens'; group: string | null; focus?: string } | { kind: 'node'; path: string } | { kind: 'text'; key: string }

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

const clean = (s: ChunkStyle): ChunkStyle => {
  const out = { ...s }
  for (const k of Object.keys(out) as (keyof ChunkStyle)[]) if (out[k] === undefined || out[k] === false) delete out[k]
  return out
}

const styleOf = (d: Design, path: string): ChunkStyle => {
  const id = chunkIdOf(path)
  return (id ? d.chunks[id]?.style : d.elements?.[path]?.style) ?? {}
}

export default function Editor() {
  const [saved, setSaved] = useState<Design>(() => clone(fileDesign as Design))
  const h = useHistory<Design>(saved)
  const design = h.value
  const dirty = !same(design, saved)

  const [sel, setSel] = useState<Selection>({ kind: 'tokens', group: null })
  const [leftTab, setLeftTab] = useState<'layers' | 'tokens'>('layers')
  const [device, setDevice] = useState<DeviceId>('mobile')
  const [zoom, setZoom] = useState<'fit' | number>('fit')
  const [selectMode, setSelectMode] = useState(true)
  const [present, setPresent] = useState<{ chunks: string[]; texts: Record<string, string> }>({ chunks: [], texts: {} })
  const [tree, setTree] = useState<LayerNode[]>([])
  const [info, setInfo] = useState<Inspect | null>(null)
  const [expanded, setExpanded] = useState<Set<string>>(() => new Set())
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
  const layersBox = useRef<HTMLDivElement>(null)
  const [canvasSize, setCanvasSize] = useState({ w: 800, h: 600 })

  const say = useCallback((text: string, tone?: 'ok' | 'err') => {
    setToast({ text, tone })
    window.setTimeout(() => setToast((t) => (t?.text === text ? null : t)), 3200)
  }, [])

  const selPath = sel.kind === 'node' ? sel.path : null
  const trail = useMemo(() => (selPath ? trailTo(tree, selPath) : []), [tree, selPath])

  /* ── 미리보기와 통신 ── */
  const send = useCallback((msg: DesignMessage) => frame.current?.contentWindow?.postMessage(msg, location.origin), [])
  const designRef = useRef(design)
  const selectModeRef = useRef(selectMode)
  const selPathRef = useRef(selPath)
  useLayoutEffect(() => {
    designRef.current = design
    selectModeRef.current = selectMode
    selPathRef.current = selPath
  })

  useEffect(() => send({ type: 'design:update', design }), [design, send])
  useEffect(() => send({ type: 'design:mode', select: selectMode }), [selectMode, send])
  useEffect(() => send({ type: 'design:highlight', path: selPath }), [selPath, send])

  useEffect(() => {
    const onMsg = (e: MessageEvent<DesignMessage>) => {
      if (e.origin !== location.origin || e.source !== frame.current?.contentWindow) return
      const m = e.data
      if (m?.type === 'design:ready') {
        send({ type: 'design:update', design: designRef.current })
        send({ type: 'design:mode', select: selectModeRef.current })
        send({ type: 'design:highlight', path: selPathRef.current })
      } else if (m?.type === 'design:select') {
        setSel({ kind: 'node', path: m.path })
        setLeftTab('layers')
      } else if (m?.type === 'design:present') {
        setPresent({ chunks: m.chunks, texts: m.texts })
      } else if (m?.type === 'design:tree') {
        setTree(m.nodes)
      } else if (m?.type === 'design:inspect') {
        setInfo(m.info)
      }
    }
    window.addEventListener('message', onMsg)
    return () => window.removeEventListener('message', onMsg)
  }, [send])

  // 선택된 레이어의 조상을 펼치고 목록에서 보이게
  useEffect(() => {
    if (trail.length < 2) return
    setExpanded((prev) => {
      const need = trail.slice(0, -1).filter((n) => !prev.has(n.path))
      if (!need.length) return prev
      const next = new Set(prev)
      for (const n of need) next.add(n.path)
      return next
    })
  }, [trail])
  useEffect(() => {
    if (!selPath) return
    requestAnimationFrame(() => {
      const row = [...(layersBox.current?.querySelectorAll<HTMLElement>('[data-path]') ?? [])].find((r) => r.dataset.path === selPath)
      row?.scrollIntoView({ block: 'nearest' })
    })
  }, [selPath, expanded, leftTab])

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

  const nodeName = (path: string) => trailTo(tree, path).at(-1)?.name

  const setNodeStyle = (path: string, patch: Partial<ChunkStyle> | null, key: string) =>
    h.set((d) => {
      const id = chunkIdOf(path)
      if (id) {
        const prev = d.chunks[id] ?? { label: nodeName(path) ?? id, style: {} }
        const style = patch ? clean({ ...prev.style, ...patch }) : {}
        return { ...d, chunks: { ...d.chunks, [id]: { ...prev, style } } }
      }
      const elements = { ...(d.elements ?? {}) }
      const prev = elements[path] ?? { label: nodeName(path), style: {} }
      const style = patch ? clean({ ...prev.style, ...patch }) : {}
      const next = { ...prev, style }
      if (!patch) delete next.text
      if (!Object.keys(style).length && !next.text) delete elements[path]
      else elements[path] = next
      return { ...d, elements }
    }, `node:${path}:${key}`)

  const setElementText = (path: string, v: string) =>
    h.set((d) => {
      const elements = { ...(d.elements ?? {}) }
      const prev = elements[path] ?? { label: nodeName(path), style: {} }
      const next = { ...prev }
      if (v) next.text = v
      else delete next.text
      if (!Object.keys(next.style).length && !next.text) delete elements[path]
      else elements[path] = next
      return { ...d, elements }
    }, `text:${path}`)

  const setText = (key: string, v: string) =>
    h.set((d) => {
      const texts = { ...d.texts }
      if (v) texts[key] = v
      else delete texts[key]
      return { ...d, texts }
    }, `text:${key}`)

  const modified = useCallback(
    (path: string) => {
      const id = chunkIdOf(path)
      if (id) return Object.keys(design.chunks[id]?.style ?? {}).length > 0
      return !!design.elements?.[path]
    },
    [design],
  )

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
  const exportJsonRef = useRef(exportJson)
  const trailRef = useRef(trail)
  useLayoutEffect(() => {
    exportJsonRef.current = exportJson
    trailRef.current = trail
  })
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
      } else if (typing) return
      else if (!mod && e.key.toLowerCase() === 'v') setSelectMode((s) => !s)
      else if (e.key === 'Escape') setSel({ kind: 'tokens', group: null })
      else if (e.key === 'Enter') {
        const t = trailRef.current
        if (e.shiftKey && t.length > 1) setSel({ kind: 'node', path: t[t.length - 2].path })
        else if (!e.shiftKey && t.at(-1)?.children[0]) setSel({ kind: 'node', path: t.at(-1)!.children[0].path })
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [h, save])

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
  const shownTree = useMemo(() => filterTree(tree, q), [tree, q])
  const absentChunks = Object.keys(design.chunks).filter((id) => !present.chunks.includes(id) && match(id, design.chunks[id].label))
  const absentTexts = [...new Set([...Object.keys(TEXT_LABELS), ...Object.keys(design.texts)])].filter((k) => present.texts[k] === undefined && match(k, TEXT_LABELS[k] ?? ''))
  const orphanElements = Object.keys(design.elements ?? {}).filter((p) => !trailTo(tree, p).length && match(p, design.elements![p].label ?? ''))
  const extraTokens = Object.keys(design.tokens).filter((k) => tokenMeta(k).group === 'etc')
  const toggle = useCallback((path: string) => setExpanded((prev) => {
    const next = new Set(prev)
    if (next.has(path)) next.delete(path)
    else next.add(path)
    return next
  }), [])
  const selectNode = useCallback((path: string) => setSel({ kind: 'node', path }), [])
  const hover = useCallback((path: string | null) => send({ type: 'design:hover', path }), [send])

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
          <p>앱 전체에서 쓰는 색·모양·서체. 바꾸면 모든 화면에 퍼집니다. 미리보기에서 요소를 누르면 그 레이어만 고칠 수 있어요.</p>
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
  } else if (sel.kind === 'node') {
    const path = sel.path
    const node = trail.at(-1)
    const id = chunkIdOf(path)
    const textKey = node?.textKey
    const inDom = id ? present.chunks.includes(id) : !!node
    const liveText = info?.path === path ? info.text : null
    inspector = (
      <NodeInspector
        key={path}
        path={path}
        node={node ?? (id ? { path, name: design.chunks[id]?.label ?? id, kind: 'chunk', children: [] } : design.elements?.[path] ? { path, name: design.elements[path].label ?? path, kind: 'frame', children: [] } : undefined)}
        parent={trail.length > 1 ? trail[trail.length - 2] : undefined}
        info={info}
        style={styleOf(design, path)}
        text={textKey ? design.texts[textKey] : design.elements?.[path]?.text}
        textEditable={!!textKey || liveText !== null || !!design.elements?.[path]?.text}
        inDom={inDom}
        onStyle={(patch, key) => setNodeStyle(path, patch, key)}
        onText={(v) => (textKey ? setText(textKey, v) : setElementText(path, v))}
        onClearAll={() => {
          setNodeStyle(path, null, 'clear')
          if (textKey) setText(textKey, '')
        }}
        onSelect={selectNode}
      />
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
    const keys = (a: object = {}, b: object = {}) => new Set([...Object.keys(a), ...Object.keys(b)])
    for (const k of keys(design.tokens, saved.tokens)) if (design.tokens[k] !== saved.tokens[k]) n++
    for (const k of keys(design.chunks, saved.chunks)) if (!same(design.chunks[k]?.style ?? {}, saved.chunks[k]?.style ?? {})) n++
    for (const k of keys(design.elements, saved.elements)) if (!same(design.elements?.[k], saved.elements?.[k])) n++
    for (const k of keys(design.texts, saved.texts)) if (design.texts[k] !== saved.texts[k]) n++
    return n
  }, [design, saved])

  const layerCount = useMemo(() => {
    let n = 0
    const walk = (ns: LayerNode[]) => ns.forEach((x) => (n++, walk(x.children)))
    walk(tree)
    return n
  }, [tree])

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
        {/* ───── 왼쪽: 레이어 / 토큰 ───── */}
        <aside className="ed-layers">
          <div className="ed-tabs" role="tablist">
            <button role="tab" aria-selected={leftTab === 'layers'} className={leftTab === 'layers' ? 'is-on' : ''} onClick={() => setLeftTab('layers')}>
              레이어 <small>{layerCount}</small>
            </button>
            <button role="tab" aria-selected={leftTab === 'tokens'} className={leftTab === 'tokens' ? 'is-on' : ''} onClick={() => setLeftTab('tokens')}>
              토큰 <small>{Object.keys(design.tokens).length}</small>
            </button>
          </div>
          <div className="ed-search">
            <input className="ed-input" placeholder={leftTab === 'layers' ? '레이어 검색 (이름·경로)' : '토큰 검색'} value={query} onChange={(e) => setQuery(e.target.value)} />
          </div>
          <div className="ed-layers__scroll" ref={layersBox}>
            {leftTab === 'layers' ? (
              <>
                {tree.length === 0 && <p className="ed-empty">미리보기를 불러오는 중…</p>}
                <div className="ed-tree">
                  <LayerTree
                    nodes={shownTree}
                    selected={selPath}
                    expanded={expanded}
                    forceOpen={!!q}
                    modified={modified}
                    onSelect={selectNode}
                    onToggle={toggle}
                    onHover={hover}
                  />
                </div>
                {(absentChunks.length > 0 || absentTexts.length > 0 || orphanElements.length > 0) && (
                  <>
                    <h3 className="ed-layers__title">지금 화면에 없음</h3>
                    {absentChunks.map((id) => (
                      <button key={id} className={`ed-layer is-absent${selPath === chunkPath(id) ? ' is-sel' : ''}`} onClick={() => selectNode(chunkPath(id))}>
                        <span className="ed-layer__icon">◇</span>
                        <span className="ed-layer__name">{design.chunks[id].label}</span>
                        {modified(chunkPath(id)) && <span className="ed-mod" />}
                      </button>
                    ))}
                    {orphanElements.map((p) => (
                      <button key={p} className={`ed-layer is-absent${selPath === p ? ' is-sel' : ''}`} onClick={() => selectNode(p)} title={p}>
                        <span className="ed-layer__icon">#</span>
                        <span className="ed-layer__name">{design.elements![p].label ?? p}</span>
                        <span className="ed-mod" />
                      </button>
                    ))}
                    {absentTexts.map((k) => (
                      <button key={k} className={`ed-layer is-absent${sel.kind === 'text' && sel.key === k ? ' is-sel' : ''}`} onClick={() => setSel({ kind: 'text', key: k })}>
                        <span className="ed-layer__icon">T</span>
                        <span className="ed-layer__name">{TEXT_LABELS[k] ?? k}</span>
                        {design.texts[k] && <span className="ed-mod" />}
                      </button>
                    ))}
                  </>
                )}
              </>
            ) : (
              <>
                <h3 className="ed-layers__title">
                  <button className={sel.kind === 'tokens' && !sel.group ? 'is-sel' : ''} onClick={() => setSel({ kind: 'tokens', group: null })}>
                    전체 토큰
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
              </>
            )}
          </div>
          <p className="ed-layers__foot">
            {leftTab === 'layers' ? '클릭: 가장 안쪽 요소 · Alt+클릭: 구역 · Shift+Enter: 상위 · Enter: 하위' : '토큰은 앱 전체 색·모양·서체'}
          </p>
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
              <button className={selectMode ? 'is-on' : ''} onClick={() => setSelectMode(true)} title="클릭으로 레이어 선택 (V)">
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
          {trail.length > 0 && (
            <nav className="ed-crumbs" aria-label="선택 경로">
              {trail.map((n, i) => (
                <span key={n.path}>
                  {i > 0 && <span className="ed-crumbs__sep">›</span>}
                  <button className={i === trail.length - 1 ? 'is-cur' : ''} onClick={() => selectNode(n.path)}>
                    {n.name}
                  </button>
                </span>
              ))}
            </nav>
          )}
          <div className="ed-canvas" ref={canvas}>
            <div className="ed-device" style={{ width: dev.w * scale, height: dev.h * scale }}>
              <div className="ed-device__label">
                {dev.label} · {dev.w}×{dev.h} · {Math.round(scale * 100)}%
              </div>
              <iframe key={frameKey} ref={frame} title="미리보기" src="/?editor=1" style={{ width: dev.w, height: dev.h, transform: `scale(${scale})` }} />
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
