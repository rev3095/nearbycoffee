import { useRef, type PointerEvent } from 'react'
import '../mobile.css'

/** 모바일 바텀시트 높이 단계. 데스크톱(>760px)에서는 CSS 가 무시한다. */
export type SheetLevel = 'peek' | 'half' | 'full'

const ORDER: SheetLevel[] = ['peek', 'half', 'full']
const LABEL: Record<SheetLevel, string> = { peek: '목록 펼치기', half: '전체 화면으로', full: '지도 보기' }

/**
 * 시트 손잡이: 위/아래로 끌면 한 단계씩, 탭하면 다음 단계로 (full 에서 탭하면 peek).
 * 손가락을 떼는 순간의 이동 방향만 보므로 지도·목록 스크롤과 충돌하지 않는다.
 */
export function SheetHandle({ level, onChange }: { level: SheetLevel; onChange: (l: SheetLevel) => void }) {
  const start = useRef<number | null>(null)
  const i = ORDER.indexOf(level)

  const down = (e: PointerEvent) => {
    start.current = e.clientY
    e.currentTarget.setPointerCapture(e.pointerId)
  }
  const up = (e: PointerEvent) => {
    if (start.current == null) return
    const dy = e.clientY - start.current
    start.current = null
    if (dy < -24) onChange(ORDER[Math.min(i + 1 + (dy < -220 ? 1 : 0), 2)])
    else if (dy > 24) onChange(ORDER[Math.max(i - 1 - (dy > 220 ? 1 : 0), 0)])
    else onChange(level === 'full' ? 'peek' : ORDER[i + 1])
  }

  return (
    <button
      type="button"
      className="sheet-handle"
      aria-label={LABEL[level]}
      onPointerDown={down}
      onPointerUp={up}
      onPointerCancel={() => (start.current = null)}
    >
      <span />
    </button>
  )
}
