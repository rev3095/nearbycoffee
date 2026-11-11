/** 디자인 chunk(src/design/design.json)의 모양. 앱(applyDesign)과 편집기(src/editor)가 같이 쓴다. */

export type ChunkStyle = {
  background?: string
  color?: string
  borderColor?: string
  /** px */
  borderWidth?: number
  /** px */
  radius?: number
  /** px */
  padding?: number
  /** px */
  margin?: number
  /** px (flex/grid 간격) */
  gap?: number
  /** px */
  fontSize?: number
  fontWeight?: number
  fontFamily?: string
  /** 배수 (1.5 = 150%) */
  lineHeight?: number
  /** px */
  letterSpacing?: number
  textAlign?: 'left' | 'center' | 'right'
  shadow?: string
  /** 0 ~ 1 */
  opacity?: number
  hidden?: boolean
}

export type Chunk = { label: string; style: ChunkStyle }

/** 개별 요소 덮어쓰기. 키는 가장 가까운 [data-chunk] 에서 시작하는 CSS 경로 (반복되는 카드는 모두에 적용) */
export type ElementOverride = { label?: string; style: ChunkStyle; text?: string }

export type Design = {
  version: number
  /** :root CSS 변수 (theme.css 를 덮어쓴다) */
  tokens: Record<string, string>
  /** [data-chunk="id"] 구역별 스타일 덮어쓰기 */
  chunks: Record<string, Chunk>
  /** 구역 안의 개별 요소(레이어) 덮어쓰기 */
  elements?: Record<string, ElementOverride>
  /** [data-text="key"] 문구 덮어쓰기 (빈 문자열·없음 = 원래 문구) */
  texts: Record<string, string>
}

export type LayerKind = 'chunk' | 'frame' | 'text' | 'button' | 'input' | 'image'

/** 미리보기 DOM 을 편집기 레이어 패널용으로 옮긴 나무 */
export type LayerNode = {
  path: string
  name: string
  kind: LayerKind
  chunk?: string
  textKey?: string
  /** 같은 구역이 여러 번 반복될 때 개수 (첫 번째만 나무에 넣는다) */
  count?: number
  children: LayerNode[]
}

export type Inspect = {
  path: string
  /** 계산된 현재 스타일 (편집기 placeholder 용) */
  computed: Record<string, string>
  width: number
  height: number
  /** 자식 요소 없이 글자만 있으면 그 글자, 아니면 null */
  text: string | null
  matches: number
}

/** 편집기 ↔ 미리보기(iframe) 메시지 */
export type DesignMessage =
  | { type: 'design:update'; design: Design }
  | { type: 'design:mode'; select: boolean }
  | { type: 'design:highlight'; path: string | null }
  | { type: 'design:hover'; path: string | null }
  | { type: 'design:ready' }
  | { type: 'design:select'; path: string }
  | { type: 'design:tree'; nodes: LayerNode[] }
  | { type: 'design:inspect'; info: Inspect | null }
  | { type: 'design:present'; chunks: string[]; texts: Record<string, string> }

export const chunkPath = (id: string) => `[data-chunk="${id}"]`
/** 경로가 구역 자체면 그 id */
export const chunkIdOf = (path: string) => path.match(/^\[data-chunk="([^"]+)"\]$/)?.[1] ?? null

const px = (n: number) => `${n}px`

/** 스타일 → CSS 선언 목록 (모두 !important: 앱 CSS 의 더 구체적인 선택자도 이기도록) */
export function chunkDeclarations(s: ChunkStyle): string[] {
  const out: string[] = []
  const add = (prop: string, v: string | number | undefined, fmt: (x: never) => string = String) => {
    if (v === undefined || v === '' || (typeof v === 'number' && Number.isNaN(v))) return
    out.push(`${prop}: ${fmt(v as never)} !important`)
  }
  add('background', s.background)
  add('color', s.color)
  add('border-color', s.borderColor)
  if (s.borderWidth !== undefined) {
    add('border-width', s.borderWidth, px)
    if (s.borderWidth > 0) out.push('border-style: solid !important')
  }
  add('border-radius', s.radius, px)
  add('padding', s.padding, px)
  add('margin', s.margin, px)
  add('gap', s.gap, px)
  add('font-size', s.fontSize, px)
  add('font-weight', s.fontWeight)
  add('font-family', s.fontFamily)
  add('line-height', s.lineHeight)
  add('letter-spacing', s.letterSpacing, px)
  add('text-align', s.textAlign)
  add('box-shadow', s.shadow)
  add('opacity', s.opacity)
  if (s.hidden) out.push('display: none !important')
  return out
}

export function designCss(d: Design): string {
  const rules: string[] = []
  const rule = (sel: string, style: ChunkStyle | undefined) => {
    const decl = chunkDeclarations(style ?? {})
    if (decl.length) rules.push(`${sel} {\n  ${decl.join(';\n  ')};\n}`)
  }
  for (const [id, chunk] of Object.entries(d.chunks)) rule(`[data-chunk="${CSS.escape(id)}"]`, chunk.style)
  // 요소 규칙은 구역 규칙 뒤에 (같은 !important 끼리는 뒤가 이긴다)
  for (const [path, el] of Object.entries(d.elements ?? {})) rule(path, el.style)
  return rules.join('\n')
}
