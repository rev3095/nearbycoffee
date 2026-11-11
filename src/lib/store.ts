import { useCallback, useState } from 'react'

/** 브라우저 localStorage 에 보관하는 상태. (M4에서 공용 DB로 교체할 자리) */
export function useStored<T>(key: string, initial: T): [T, (updater: (prev: T) => T) => void] {
  const [value, setValue] = useState<T>(() => {
    try {
      const raw = localStorage.getItem(key)
      return raw ? (JSON.parse(raw) as T) : initial
    } catch {
      return initial
    }
  })

  const update = useCallback(
    (updater: (prev: T) => T) => {
      setValue((prev) => {
        const next = updater(prev)
        try {
          localStorage.setItem(key, JSON.stringify(next))
        } catch {
          // 저장 공간이 막혀 있어도 화면 상태는 유지한다.
        }
        return next
      })
    },
    [key],
  )

  return [value, update]
}
