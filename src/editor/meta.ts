/** 편집기 표시용 메타데이터 (design.json 에는 값만, 이름·그룹은 여기서) */

export type TokenKind = 'color' | 'length' | 'shadow' | 'font'

export const TOKEN_GROUPS: { id: string; label: string; tokens: { key: string; label: string; kind: TokenKind }[] }[] = [
  {
    id: 'surface',
    label: '바탕·종이',
    tokens: [
      { key: '--ivory', label: '아이보리 (배경)', kind: 'color' },
      { key: '--paper', label: '종이 (카드)', kind: 'color' },
      { key: '--cream', label: '크림', kind: 'color' },
      { key: '--line', label: '선', kind: 'color' },
    ],
  },
  {
    id: 'ink',
    label: '잉크·글자',
    tokens: [
      { key: '--espresso', label: '에스프레소 (진한 글자)', kind: 'color' },
      { key: '--coffee', label: '커피 (본문)', kind: 'color' },
      { key: '--mocha', label: '모카 (보조 글자)', kind: 'color' },
      { key: '--latte', label: '라떼 (흐린 글자)', kind: 'color' },
    ],
  },
  {
    id: 'accent',
    label: '포인트 색',
    tokens: [
      { key: '--sage', label: '세이지', kind: 'color' },
      { key: '--sage-soft', label: '세이지 연하게', kind: 'color' },
      { key: '--terracotta', label: '테라코타', kind: 'color' },
      { key: '--terracotta-soft', label: '테라코타 연하게', kind: 'color' },
      { key: '--mustard', label: '머스터드', kind: 'color' },
      { key: '--navy', label: '네이비', kind: 'color' },
    ],
  },
  {
    id: 'shape',
    label: '모양',
    tokens: [
      { key: '--radius', label: '모서리', kind: 'length' },
      { key: '--shadow', label: '그림자', kind: 'shadow' },
    ],
  },
  {
    id: 'type',
    label: '서체',
    tokens: [
      { key: '--font-body', label: '본문 서체', kind: 'font' },
      { key: '--font-head', label: '제목 서체', kind: 'font' },
      { key: '--font-num', label: '숫자 서체', kind: 'font' },
    ],
  },
]

export const FONT_PRESETS: { label: string; value: string }[] = [
  { label: 'Pretendard (고딕)', value: "'Pretendard Variable', Pretendard, 'Apple SD Gothic Neo', 'Malgun Gothic', sans-serif" },
  { label: 'Noto Serif KR (명조)', value: "'Noto Serif KR', 'Nanum Myeongjo', serif" },
  { label: 'IBM Plex Mono (고정폭)', value: "'IBM Plex Mono', ui-monospace, 'Cascadia Mono', monospace" },
  { label: '시스템 고딕', value: "system-ui, 'Apple SD Gothic Neo', 'Malgun Gothic', sans-serif" },
  { label: '시스템 명조', value: "'Nanum Myeongjo', 'Batang', serif" },
]

export const SHADOW_PRESETS: { label: string; value: string }[] = [
  { label: '없음 (평평하게)', value: 'none' },
  { label: '살짝', value: '0 1px 2px rgba(28,25,23,.08)' },
  { label: '보통', value: '0 4px 14px rgba(28,25,23,.12)' },
  { label: '진하게', value: '0 10px 30px rgba(28,25,23,.2)' },
  { label: '종이 그림자', value: '3px 3px 0 var(--line)' },
]

export const DEVICES = {
  mobile: { label: '모바일', w: 390, h: 844 },
  tablet: { label: '태블릿', w: 768, h: 1024 },
  desktop: { label: '데스크톱', w: 1440, h: 900 },
} as const
export type DeviceId = keyof typeof DEVICES

export const TEXT_LABELS: Record<string, string> = {
  title: '사이트 제목',
  tagline: '한 줄 소개',
}

export const tokenMeta = (key: string) => {
  for (const g of TOKEN_GROUPS) for (const t of g.tokens) if (t.key === key) return { ...t, group: g.id }
  return { key, label: key, kind: (key.startsWith('--font') ? 'font' : 'color') as TokenKind, group: 'etc' }
}
