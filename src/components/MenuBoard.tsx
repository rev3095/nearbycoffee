import { useState } from 'react'
import { standardRecipe } from '../data/recipes'
import { isAmericano, menuMl, menuPrice, per100ml, won } from '../lib/cafe'
import type { MenuItem, MenuTag, Temp } from '../lib/types'

export const TAG_LABEL: Record<MenuTag, string> = { new: 'NEW', hot: 'HOT', sale: 'SALE', soldout: 'SOLD OUT' }

/** 메뉴판: 메뉴마다 가격·용량·100ml당 가격, 왼쪽 위 둥근 태그, 누르면 표준 레시피 */
export default function MenuBoard({ menus, temp }: { menus: MenuItem[]; temp: Temp }) {
  const [openName, setOpenName] = useState<string | null>(null)

  return (
    <ul className="board">
      {menus.map((m) => {
        const price = menuPrice(m, temp)
        const ml = menuMl(m, temp)
        const unit = per100ml(price, ml)
        const tag = m.tags?.[0]
        const open = openName === m.name
        const recipe = open ? standardRecipe(m.name, temp, ml) : null
        return (
          <li key={m.name} className={`board__item${tag === 'soldout' ? ' is-soldout' : ''}${isAmericano(m) ? ' is-key' : ''}${open ? ' is-open' : ''}`}>
            {tag && <span className={`tag tag--${tag}`}>{TAG_LABEL[tag]}</span>}
            <button type="button" className="board__head" aria-expanded={open} onClick={() => setOpenName(open ? null : m.name)}>
              <span className="board__name">{m.name}</span>
              <span className="board__price">{won(price)}</span>
              <span className="board__meta">
                {ml ? `${ml}ml` : '용량 미등록'}
                {unit != null && ` · 100ml당 ${unit.toLocaleString('ko-KR')}원`}
              </span>
              <span className="board__meta board__both">
                HOT {won(m.hot)} / ICE {won(m.ice)}
              </span>
            </button>

            {open && (
              <div className="recipe">
                {recipe ? (
                  <>
                    <p className="recipe__title">
                      표준 레시피 · {temp === 'ice' ? 'ICE' : 'HOT'} {recipe.cupMl}ml 컵{recipe.assumedCup ? ' (기준 컵)' : ''}
                    </p>
                    <dl>
                      {recipe.lines.map((l) => (
                        <div key={l.item}>
                          <dt>{l.item}</dt>
                          <dd>{l.amount}</dd>
                        </div>
                      ))}
                    </dl>
                    {recipe.tip && <p className="recipe__tip">{recipe.tip}</p>}
                    <p className="recipe__note">프랜차이즈 표준 레시피 기준 추정치예요. 브랜드·매장마다 달라요.</p>
                  </>
                ) : (
                  <p className="recipe__note">이 메뉴는 아직 표준 레시피가 없어요.</p>
                )}
              </div>
            )}
          </li>
        )
      })}
    </ul>
  )
}
