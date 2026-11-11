import { useCallback, useRef, useState } from 'react'

type State<T> = { past: T[]; present: T; future: T[] }

/**
 * 실행취소/다시실행 기록.
 * set(next, key) — 같은 key(예: 슬라이더 하나)로 0.8초 안에 연달아 바꾸면 한 단계로 합친다.
 */
export function useHistory<T>(initial: T) {
  const [s, setS] = useState<State<T>>({ past: [], present: initial, future: [] })
  const last = useRef<{ key: string; at: number } | null>(null)

  const set = useCallback((next: T | ((prev: T) => T), key?: string) => {
    // 합칠지 여부는 updater 밖에서 정한다 (StrictMode 는 updater 를 두 번 돌린다)
    const now = Date.now()
    const merge = !!key && !!last.current && last.current.key === key && now - last.current.at < 800
    last.current = key ? { key, at: now } : null
    setS((cur) => {
      const value = typeof next === 'function' ? (next as (p: T) => T)(cur.present) : next
      if (Object.is(value, cur.present)) return cur
      return {
        past: merge ? cur.past : [...cur.past, cur.present].slice(-200),
        present: value,
        future: [],
      }
    })
  }, [])

  const undo = useCallback(() => {
    last.current = null
    setS((cur) => (cur.past.length ? { past: cur.past.slice(0, -1), present: cur.past[cur.past.length - 1], future: [cur.present, ...cur.future] } : cur))
  }, [])

  const redo = useCallback(() => {
    last.current = null
    setS((cur) => (cur.future.length ? { past: [...cur.past, cur.present], present: cur.future[0], future: cur.future.slice(1) } : cur))
  }, [])

  return { value: s.present, set, undo, redo, canUndo: s.past.length > 0, canRedo: s.future.length > 0 }
}
