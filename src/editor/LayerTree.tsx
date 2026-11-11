import { memo } from 'react'
import type { LayerKind, LayerNode } from '../design/types'

const ICON: Record<LayerKind, string> = {
  chunk: '◇',
  frame: '#',
  text: 'T',
  button: '▢',
  input: '⌨',
  image: '◐',
}

/** 검색어에 맞는 노드(또는 그 자손이 맞는 노드)만 남긴다 */
export function filterTree(nodes: LayerNode[], q: string): LayerNode[] {
  if (!q) return nodes
  const out: LayerNode[] = []
  for (const n of nodes) {
    const kids = filterTree(n.children, q)
    if (kids.length || n.name.toLowerCase().includes(q) || n.path.toLowerCase().includes(q)) out.push({ ...n, children: kids })
  }
  return out
}

/** path 까지 이어지는 조상 경로들 (자기 자신 포함). 못 찾으면 [] */
export function trailTo(nodes: LayerNode[], path: string): LayerNode[] {
  for (const n of nodes) {
    if (n.path === path) return [n]
    const t = trailTo(n.children, path)
    if (t.length) return [n, ...t]
  }
  return []
}

type Props = {
  nodes: LayerNode[]
  depth?: number
  selected: string | null
  expanded: Set<string>
  forceOpen: boolean
  modified: (path: string) => boolean
  onSelect: (path: string) => void
  onToggle: (path: string) => void
  onHover: (path: string | null) => void
}

export const LayerTree = memo(function LayerTree({ nodes, depth = 0, ...p }: Props) {
  return (
    <>
      {nodes.map((n) => {
        const open = p.forceOpen || p.expanded.has(n.path)
        const hasKids = n.children.length > 0
        return (
          <div key={n.path} className="ed-tree__item">
            <div
              className={`ed-layer ed-layer--tree ed-kind-${n.kind}${p.selected === n.path ? ' is-sel' : ''}`}
              style={{ paddingLeft: 6 + depth * 14 }}
              onClick={() => p.onSelect(n.path)}
              onMouseEnter={() => p.onHover(n.path)}
              onMouseLeave={() => p.onHover(null)}
              data-path={n.path}
              title={n.path}
            >
              <button
                type="button"
                className={`ed-caret${hasKids ? '' : ' is-empty'}${open ? ' is-open' : ''}`}
                tabIndex={-1}
                aria-label={open ? '접기' : '펼치기'}
                onClick={(e) => {
                  e.stopPropagation()
                  if (hasKids) p.onToggle(n.path)
                }}
              >
                ▸
              </button>
              <span className="ed-layer__icon">{ICON[n.kind]}</span>
              <span className="ed-layer__name">{n.name}</span>
              {n.count && <span className="ed-badge" title={`화면에 ${n.count}개 — 모두에 적용`}>×{n.count}</span>}
              {p.modified(n.path) && <span className="ed-mod" title="덮어쓰기 있음" />}
            </div>
            {open && hasKids && <LayerTree nodes={n.children} depth={depth + 1} {...p} />}
          </div>
        )
      })}
    </>
  )
})
