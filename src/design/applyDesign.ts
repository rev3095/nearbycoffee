/**
 * 디자인 chunk(design.json) 런타임 적용기.
 * - :root 변수(tokens), [data-chunk] 스타일, [data-text] 문구를 덮어쓴다.
 * - ?editor=1 로 열리면 편집기(editor.html)의 미리보기로 동작: postMessage 로 받은 디자인을 즉시 적용하고,
 *   [data-chunk] 요소에 hover 외곽선을 그리며 클릭하면 부모 창에 선택을 알린다.
 */
import initial from './design.json'
import { designCss, type Design, type DesignMessage } from './types'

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

const originals = new WeakMap<Element, string>()

function applyTexts(d: Design) {
  document.querySelectorAll<HTMLElement>('[data-text]').forEach((el) => {
    const key = el.dataset.text!
    const override = d.texts[key]
    // 자식 요소가 있으면 React 가 관리하는 구조를 깨뜨릴 수 있어 건드리지 않는다
    if (el.children.length) return
    if (!originals.has(el)) originals.set(el, el.textContent ?? '')
    const want = override ? override : originals.get(el)!
    if (el.textContent !== want) el.textContent = want
  })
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

// 나중에 그려지는 [data-text] 요소에도 문구를 적용 (+ 편집기에 현재 DOM 상태 보고)
let pending = 0
const observer = new MutationObserver(() => {
  if (pending) return
  pending = requestAnimationFrame(() => {
    pending = 0
    applyTexts(current)
    if (isEditor) reportPresent()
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
  let selectedId: string | null = null
  let hoverEl: HTMLElement | null = null

  const box = (color: string, dashed: boolean) => {
    const el = document.createElement('div')
    el.setAttribute('aria-hidden', 'true')
    Object.assign(el.style, {
      position: 'fixed',
      pointerEvents: 'none',
      zIndex: '2147483646',
      border: `${dashed ? 1.5 : 2}px ${dashed ? 'dashed' : 'solid'} ${color}`,
      borderRadius: '3px',
      display: 'none',
      transition: 'all 80ms ease-out',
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
    })
    el.appendChild(tag)
    document.documentElement.appendChild(el)
    return el
  }
  const hoverBox = box('#b0452b', true)
  const selBox = box('#22354a', false)

  const place = (b: HTMLElement, target: Element | null) => {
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
    const id = (target as HTMLElement).dataset.chunk!
    ;(b.firstChild as HTMLElement).textContent = current.chunks[id]?.label ? `${current.chunks[id].label} · ${id}` : id
    ;(b.firstChild as HTMLElement).style.top = r.top < 22 ? `${r.height + 4}px` : '-20px'
  }

  const chunkOf = (t: EventTarget | null) => (t instanceof Element ? t.closest<HTMLElement>('[data-chunk]') : null)
  const selectedEl = () => (selectedId ? document.querySelector(`[data-chunk="${CSS.escape(selectedId)}"]`) : null)

  const tick = () => {
    place(selBox, selectedEl())
    place(hoverBox, selectMode && hoverEl && hoverEl !== selectedEl() ? hoverEl : null)
    requestAnimationFrame(tick)
  }
  requestAnimationFrame(tick)

  document.addEventListener('pointermove', (e) => (hoverEl = chunkOf(e.target)), true)
  document.addEventListener('pointerleave', () => (hoverEl = null), true)
  document.documentElement.addEventListener('mouseleave', () => (hoverEl = null))
  document.addEventListener(
    'click',
    (e) => {
      if (!selectMode) return
      const el = chunkOf(e.target)
      e.preventDefault()
      e.stopPropagation()
      if (!el) return
      selectedId = el.dataset.chunk!
      post({ type: 'design:select', chunkId: selectedId })
    },
    true,
  )

  window.addEventListener('message', (e: MessageEvent<DesignMessage>) => {
    if (e.origin !== location.origin || !e.data || typeof e.data !== 'object') return
    const msg = e.data
    if (msg.type === 'design:update') applyDesign(msg.design)
    else if (msg.type === 'design:mode') {
      selectMode = msg.select
      document.documentElement.style.cursor = selectMode ? 'crosshair' : ''
    } else if (msg.type === 'design:highlight') {
      selectedId = msg.chunkId
      const el = selectedEl()
      if (el) {
        const r = el.getBoundingClientRect()
        if (r.bottom < 0 || r.top > innerHeight) el.scrollIntoView({ block: 'center', behavior: 'smooth' })
      }
    }
  })

  document.documentElement.style.cursor = 'crosshair'
  post({ type: 'design:ready' })
  addEventListener('load', reportPresent)
  setTimeout(reportPresent, 300)
}
