/**
 * 디자인 chunk(design.json) 런타임 적용기.
 * - :root 변수(tokens), [data-chunk] 구역 스타일, 개별 요소(elements) 스타일·문구, [data-text] 문구를 덮어쓴다.
 * - ?editor=1 로 열리면 편집기(editor.html)의 미리보기로 동작: postMessage 로 받은 디자인을 즉시 적용하고,
 *   DOM 을 레이어 나무로 보내며, hover 외곽선·클릭 선택·계산된 스타일을 부모 창에 알린다.
 */
import initial from './design.json'
import { designCss, type Design, type DesignMessage, type Inspect, type LayerKind, type LayerNode } from './types'

let current = initial as Design
let appliedTokens = new Set<string>()
const isEditor = new URLSearchParams(location.search).has('editor')

function styleEl(): HTMLStyleElement {
  let el = document.getElementById('design-overrides') as HTMLStyleElement | null
  if (!el) {
    el = document.createElement('style')
    el.id = 'design-overrides'
    document.head.appendChild(el)
  }
  // 항상 head 의 마지막에 두어 앱 CSS 보다 뒤에 오게 한다
  if (el !== document.head.lastElementChild) document.head.appendChild(el)
  return el
}

const safeAll = (sel: string): Element[] => {
  try {
    return [...document.querySelectorAll(sel)]
  } catch {
    return []
  }
}

/* ── 문구 ── */
const originals = new WeakMap<Element, string>()
const touched = new Set<Element>()

function applyTexts(d: Design) {
  const want = new Map<Element, string>()
  document.querySelectorAll<HTMLElement>('[data-text]').forEach((el) => {
    const v = d.texts[el.dataset.text!]
    if (v) want.set(el, v)
  })
  for (const [path, o] of Object.entries(d.elements ?? {})) if (o.text) for (const el of safeAll(path)) want.set(el, o.text)

  for (const [el, text] of want) {
    // 자식 요소가 있으면 React 가 관리하는 구조를 깨뜨릴 수 있어 건드리지 않는다
    if (el.children.length) continue
    if (!originals.has(el)) originals.set(el, el.textContent ?? '')
    if (el.textContent !== text) el.textContent = text
    touched.add(el)
  }
  for (const el of touched) {
    if (!el.isConnected) touched.delete(el)
    else if (!want.has(el)) {
      const o = originals.get(el)
      if (o !== undefined && el.textContent !== o) el.textContent = o
      touched.delete(el)
    }
  }
}

export function applyDesign(d: Design) {
  current = d
  const root = document.documentElement
  const next = new Set(Object.keys(d.tokens))
  for (const k of appliedTokens) if (!next.has(k)) root.style.removeProperty(k)
  for (const [k, v] of Object.entries(d.tokens)) root.style.setProperty(k, v)
  appliedTokens = next
  styleEl().textContent = designCss(d)
  applyTexts(d)
}

applyDesign(current)

// 나중에 그려지는 요소에도 문구를 적용 (+ 편집기에 레이어 나무 보고)
let pending = 0
const observer = new MutationObserver(() => {
  if (pending) return
  pending = requestAnimationFrame(() => {
    pending = 0
    applyTexts(current)
    if (isEditor) editorHooks.onDomChange()
  })
})
const startObserving = () => observer.observe(document.body, { childList: true, subtree: true, characterData: true })
if (document.body) startObserving()
else document.addEventListener('DOMContentLoaded', startObserving)

// 저장(design.json 덮어쓰기) → HMR 로 새로고침 없이 반영
if (import.meta.hot) {
  import.meta.hot.accept('./design.json', (mod) => {
    if (mod && !isEditor) applyDesign(mod.default as Design)
  })
}

/* ─────────────── 편집기 미리보기 모드 ─────────────── */

const editorHooks = { onDomChange: () => {}, afterApply: () => {} }

const SKIP = new Set(['SCRIPT', 'STYLE', 'LINK', 'META', 'NOSCRIPT', 'TEMPLATE', 'BR', 'WBR'])
const LEAF = new Set(['SVG', 'svg', 'IMG', 'PICTURE', 'VIDEO', 'CANVAS', 'IFRAME', 'INPUT', 'TEXTAREA', 'SELECT'])

/** 요소 → 가장 가까운 [data-chunk] (또는 id, body) 에서 시작하는 CSS 경로 */
export function pathOf(el: Element): string {
  const parts: string[] = []
  let cur: Element | null = el
  while (cur && cur !== document.body && cur !== document.documentElement) {
    const h = cur as HTMLElement
    if (h.dataset?.chunk) {
      parts.unshift(`[data-chunk="${h.dataset.chunk}"]`)
      return parts.join(' > ')
    }
    if (cur.id && /^[a-z][\w-]*$/i.test(cur.id)) {
      parts.unshift(`#${cur.id}`)
      return parts.join(' > ')
    }
    const parent: Element | null = cur.parentElement
    if (!parent) break
    const tag = cur.tagName.toLowerCase()
    const same = [...parent.children].filter((c) => c.tagName === cur!.tagName)
    parts.unshift(same.length > 1 ? `${tag}:nth-of-type(${same.indexOf(cur) + 1})` : tag)
    cur = parent
  }
  parts.unshift('body')
  return parts.join(' > ')
}

const TEXT_NAMES: Record<string, string> = { title: '사이트 제목', tagline: '한 줄 소개' }

function kindOf(el: Element): LayerKind {
  const h = el as HTMLElement
  if (h.dataset?.chunk) return 'chunk'
  const t = el.tagName
  if (t === 'BUTTON' || t === 'A' || h.getAttribute?.('role') === 'button' || h.getAttribute?.('role') === 'tab') return 'button'
  if (t === 'INPUT' || t === 'TEXTAREA' || t === 'SELECT' || t === 'LABEL') return 'input'
  if (t === 'IMG' || t === 'PICTURE' || t === 'VIDEO' || t === 'CANVAS' || t.toLowerCase() === 'svg') return 'image'
  if (!el.children.length && (el.textContent ?? '').trim()) return 'text'
  return 'frame'
}

const clip = (s: string, n = 28) => {
  const t = s.replace(/\s+/g, ' ').trim()
  return t.length > n ? `${t.slice(0, n)}…` : t
}

function nameOf(el: Element): string {
  const h = el as HTMLElement
  if (h.dataset?.chunk) return current.chunks[h.dataset.chunk]?.label ?? h.dataset.chunk
  if (h.dataset?.text) return TEXT_NAMES[h.dataset.text] ?? h.dataset.text
  const label = h.getAttribute?.('aria-label') || h.getAttribute?.('placeholder') || h.getAttribute?.('alt') || h.getAttribute?.('title')
  const tag = el.tagName.toLowerCase()
  if (!el.children.length && (el.textContent ?? '').trim()) return clip(el.textContent ?? '')
  if (label) return clip(label)
  const cls = typeof h.className === 'string' ? h.className.split(/\s+/).find(Boolean) : ''
  if (cls) return cls
  const text = clip(el.textContent ?? '', 20)
  return text ? `${tag} · ${text}` : tag
}

function buildTree(): LayerNode[] {
  let budget = 3000
  const seenChunks = new Set<string>()
  const walk = (el: Element, depth: number): LayerNode | null => {
    if (SKIP.has(el.tagName) || (el as HTMLElement).dataset?.designUi !== undefined) return null
    if (budget-- <= 0) return null
    const h = el as HTMLElement
    const chunk = h.dataset?.chunk
    let count: number | undefined
    if (chunk) {
      if (seenChunks.has(chunk)) return null // 반복 카드는 첫 번째만 (나머지도 같은 규칙이 적용된다)
      seenChunks.add(chunk)
      const n = document.querySelectorAll(`[data-chunk="${CSS.escape(chunk)}"]`).length
      if (n > 1) count = n
    }
    const leaf = LEAF.has(el.tagName) || chunk === 'map' || depth > 40
    const children: LayerNode[] = []
    if (!leaf) for (const c of el.children) {
      const n = walk(c, depth + 1)
      if (n) children.push(n)
    }
    return { path: pathOf(el), name: nameOf(el), kind: kindOf(el), chunk, textKey: h.dataset?.text, count, children }
  }
  // #root 안부터 (body·#root 껍데기는 건너뛴다)
  const start = document.getElementById('root') ?? document.body
  const out: LayerNode[] = []
  for (const c of start.children) {
    const n = walk(c, 0)
    if (n) out.push(n)
  }
  return out
}

let lastPresent = ''
function reportPresent() {
  const chunks = [...new Set([...document.querySelectorAll<HTMLElement>('[data-chunk]')].map((e) => e.dataset.chunk!))]
  const texts: Record<string, string> = {}
  document.querySelectorAll<HTMLElement>('[data-text]').forEach((el) => {
    texts[el.dataset.text!] = originals.get(el) ?? el.textContent ?? ''
  })
  const payload = JSON.stringify({ chunks, texts })
  if (payload === lastPresent) return
  lastPresent = payload
  post({ type: 'design:present', chunks, texts })
}

function post(msg: DesignMessage) {
  window.parent.postMessage(msg, location.origin)
}

if (isEditor && window.parent !== window) {
  let selectMode = true
  let selectedPath: string | null = null
  let hoverEl: Element | null = null
  let treeHoverPath: string | null = null

  const box = (color: string, dashed: boolean) => {
    const el = document.createElement('div')
    el.setAttribute('aria-hidden', 'true')
    el.dataset.designUi = ''
    Object.assign(el.style, {
      position: 'fixed',
      pointerEvents: 'none',
      zIndex: '2147483646',
      border: `${dashed ? 1.5 : 2}px ${dashed ? 'dashed' : 'solid'} ${color}`,
      borderRadius: '2px',
      display: 'none',
    })
    const tag = document.createElement('span')
    Object.assign(tag.style, {
      position: 'absolute',
      left: '-2px',
      top: '-20px',
      font: '600 11px/18px "IBM Plex Mono", ui-monospace, monospace',
      padding: '0 6px',
      background: color,
      color: '#faf7f0',
      borderRadius: '3px 3px 3px 0',
      whiteSpace: 'nowrap',
      maxWidth: '260px',
      overflow: 'hidden',
      textOverflow: 'ellipsis',
    })
    el.appendChild(tag)
    document.documentElement.appendChild(el)
    return el
  }
  const hoverBox = box('#b0452b', true)
  const selBox = box('#22354a', false)
  // 반복 요소(같은 경로의 다른 카드)를 옅게 표시
  const ghosts: HTMLElement[] = []

  const place = (b: HTMLElement, target: Element | null, label?: string) => {
    if (!target) return void (b.style.display = 'none')
    const r = target.getBoundingClientRect()
    if (!r.width && !r.height) return void (b.style.display = 'none')
    Object.assign(b.style, {
      display: 'block',
      left: `${r.left - 2}px`,
      top: `${r.top - 2}px`,
      width: `${r.width + 4}px`,
      height: `${r.height + 4}px`,
    })
    const tag = b.firstChild as HTMLElement | null
    if (tag) {
      tag.textContent = label ?? `${nameOf(target)} · ${Math.round(r.width)}×${Math.round(r.height)}`
      tag.style.top = r.top < 22 ? `${r.height + 4}px` : '-20px'
    }
  }

  const selectedEls = () => (selectedPath ? safeAll(selectedPath) : [])

  const tick = () => {
    const els = selectedEls()
    place(selBox, els[0] ?? null)
    while (ghosts.length < Math.min(els.length - 1, 60)) {
      const g = document.createElement('div')
      g.dataset.designUi = ''
      Object.assign(g.style, { position: 'fixed', pointerEvents: 'none', zIndex: '2147483645', border: '1px solid rgba(34,53,74,.45)', display: 'none' })
      document.documentElement.appendChild(g)
      ghosts.push(g)
    }
    ghosts.forEach((g, i) => place(g, els[i + 1] ?? null))
    const hov = treeHoverPath ? (safeAll(treeHoverPath)[0] ?? null) : selectMode ? hoverEl : null
    place(hoverBox, hov && hov !== els[0] ? hov : null)
    requestAnimationFrame(tick)
  }
  requestAnimationFrame(tick)

  const isUi = (t: EventTarget | null) => t instanceof HTMLElement && t.closest('[data-design-ui]')
  document.addEventListener('pointermove', (e) => (hoverEl = isUi(e.target) ? null : (e.target as Element)), true)
  document.documentElement.addEventListener('mouseleave', () => (hoverEl = null))

  const PROPS = [
    'background-color',
    'color',
    'border-top-color',
    'border-top-width',
    'border-top-left-radius',
    'padding-top',
    'margin-top',
    'gap',
    'font-size',
    'font-weight',
    'font-family',
    'line-height',
    'letter-spacing',
    'text-align',
    'box-shadow',
    'opacity',
    'display',
  ]
  let lastInspect = ''
  const inspect = () => {
    const els = selectedEls()
    const el = els[0]
    let info: Inspect | null = null
    if (selectedPath && el) {
      const cs = getComputedStyle(el)
      const computed: Record<string, string> = {}
      for (const p of PROPS) computed[p] = cs.getPropertyValue(p)
      const r = el.getBoundingClientRect()
      info = {
        path: selectedPath,
        computed,
        width: Math.round(r.width),
        height: Math.round(r.height),
        text: el.children.length ? null : (originals.get(el) ?? el.textContent ?? ''),
        matches: els.length,
      }
    }
    const s = JSON.stringify(info)
    if (s === lastInspect) return
    lastInspect = s
    post({ type: 'design:inspect', info })
  }

  const select = (path: string | null, fromCanvas: boolean) => {
    selectedPath = path
    lastInspect = ''
    if (path && fromCanvas) post({ type: 'design:select', path })
    inspect()
  }

  document.addEventListener(
    'click',
    (e) => {
      if (!selectMode || isUi(e.target)) return
      e.preventDefault()
      e.stopPropagation()
      if (!(e.target instanceof Element)) return
      // Alt+클릭: 바로 위 구역 선택 (피그마의 그룹 선택처럼)
      // 지도 내부·svg 조각처럼 레이어 나무에 없는 요소는 그 바깥 요소로
      const leafOuter = e.target.closest('[data-chunk="map"]') ?? e.target.closest('svg')
      const target = e.altKey ? (e.target.closest('[data-chunk]') ?? e.target) : (leafOuter ?? e.target)
      select(pathOf(target), true)
    },
    true,
  )
  // 선택 모드에서는 링크·폼이 동작하지 않게
  for (const ev of ['mousedown', 'pointerdown', 'submit', 'dblclick'])
    document.addEventListener(
      ev,
      (e) => {
        if (selectMode && !isUi(e.target)) e.preventDefault()
      },
      true,
    )

  let lastTree = ''
  let treeTimer = 0
  const sendTree = () => {
    clearTimeout(treeTimer)
    treeTimer = window.setTimeout(() => {
      const nodes = buildTree()
      const s = JSON.stringify(nodes)
      if (s !== lastTree) {
        lastTree = s
        post({ type: 'design:tree', nodes })
      }
    }, 250)
  }
  editorHooks.onDomChange = () => {
    reportPresent()
    sendTree()
    inspect()
  }

  window.addEventListener('message', (e: MessageEvent<DesignMessage>) => {
    if (e.origin !== location.origin || !e.data || typeof e.data !== 'object') return
    const msg = e.data
    if (msg.type === 'design:update') {
      applyDesign(msg.design)
      lastInspect = ''
      requestAnimationFrame(inspect)
      sendTree()
    } else if (msg.type === 'design:mode') {
      selectMode = msg.select
      document.documentElement.style.cursor = selectMode ? 'crosshair' : ''
    } else if (msg.type === 'design:hover') {
      treeHoverPath = msg.path
    } else if (msg.type === 'design:highlight') {
      if (msg.path === selectedPath) return
      select(msg.path, false)
      const el = selectedEls()[0]
      if (el) {
        const r = el.getBoundingClientRect()
        if (r.bottom < 0 || r.top > innerHeight) el.scrollIntoView({ block: 'center', behavior: 'smooth' })
      }
    }
  })

  document.documentElement.style.cursor = 'crosshair'
  post({ type: 'design:ready' })
  const kick = () => {
    reportPresent()
    sendTree()
  }
  addEventListener('load', kick)
  setTimeout(kick, 300)
}
