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
  fontSize?: number
  fontWeight?: number
  fontFamily?: string
  shadow?: string
  /** 0 ~ 1 */
  opacity?: number
  hidden?: boolean
}

export type Chunk = { label: string; style: ChunkStyle }

export type Design = {
  version: number
  /** :root CSS 변수 (theme.css 를 덮어쓴다) */
  tokens: Record<string, string>
  /** [data-chunk="id"] 구역별 스타일 덮어쓰기 */
  chunks: Record<string, Chunk>
  /** [data-text="key"] 문구 덮어쓰기 (빈 문자열·없음 = 원래 문구) */
  texts: Record<string, string>
}

/** 편집기 ↔ 미리보기(iframe) 메시지 */
export type DesignMessage =
  | { type: 'design:update'; design: Design }
  | { type: 'design:mode'; select: boolean }
  | { type: 'design:highlight'; chunkId: string | null }
  | { type: 'design:ready' }
  | { type: 'design:select'; chunkId: string }
  | { type: 'design:present'; chunks: string[]; texts: Record<string, string> }

const px = (n: number) => `${n}px`

/** chunk 스타일 → CSS 선언 목록 (모두 !important: 앱 CSS 의 더 구체적인 선택자도 이기도록) */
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
  add('font-size', s.fontSize, px)
  add('font-weight', s.fontWeight)
  add('font-family', s.fontFamily)
  add('box-shadow', s.shadow)
  add('opacity', s.opacity)
  if (s.hidden) out.push('display: none !important')
  return out
}

export function designCss(d: Design): string {
  const rules: string[] = []
  for (const [id, chunk] of Object.entries(d.chunks)) {
    const decl = chunkDeclarations(chunk.style ?? {})
    if (decl.length) rules.push(`[data-chunk="${CSS.escape(id)}"] {\n  ${decl.join(';\n  ')};\n}`)
  }
  return rules.join('\n')
}
