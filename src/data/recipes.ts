import type { Temp } from '../lib/types'

/**
 * 표준 프랜차이즈 레시피 기준의 대략적인 배합.
 * 컵 용량(ml)에서 얼음·샷·물·우유 양을 역산한 추정치다. 브랜드·매장마다 다르다.
 * 매장에서 쓰던 기준으로 고치려면 아래 상수와 RECIPES 만 손보면 된다.
 */

/** 에스프레소 1샷(ml) */
const SHOT_ML = 25
/** ICE 음료에서 얼음이 차지하는 비율 (컵 가득 기준) */
const ICE_RATIO = 0.4
/** HOT 음료를 컵에 채우는 비율 */
const HOT_FILL = 0.85
/** 용량을 모를 때 쓰는 기준 컵: ICE 16oz, HOT 12oz */
const DEFAULT_ML: Record<Temp, number> = { ice: 473, hot: 355 }

export interface RecipeLine {
  item: string
  amount: string
}

export interface Recipe {
  /** 계산에 쓴 컵 용량 */
  cupMl: number
  /** 용량 정보가 없어 기준 컵으로 계산했는지 */
  assumedCup: boolean
  lines: RecipeLine[]
  tip?: string
}

const r10 = (n: number) => Math.max(0, Math.round(n / 10) * 10)
const ml = (n: number) => `약 ${r10(n)}ml`

/** 대용량(850ml~)은 4샷, 그 외 2샷이 표준 */
const shotsFor = (cup: number) => (cup >= 850 ? 4 : 2)
/** 시럽·소스: 12oz 20ml, 16~20oz 30ml, 24oz~ 40ml (펌프 1회 ≈ 10ml) */
const syrupFor = (cup: number) => (cup >= 600 ? 40 : cup >= 420 ? 30 : 20)

interface Ctx {
  temp: Temp
  cup: number
  shots: number
  espresso: number
  /** 얼음을 뺀, 실제로 붓는 액체 총량 */
  liquid: number
}

type Build = (c: Ctx) => { lines: RecipeLine[]; tip?: string }

const shotLine = (c: Ctx, label = '에스프레소'): RecipeLine => ({ item: label, amount: `${c.shots}샷 (${ml(c.espresso)})` })
const iceLine = (c: Ctx): RecipeLine[] => (c.temp === 'ice' ? [{ item: '얼음', amount: `컵 가득 (${ml(c.cup * ICE_RATIO)} 분량)` }] : [])
const milkName = (c: Ctx) => (c.temp === 'ice' ? '우유' : '스팀 우유')

const RECIPES: { match: RegExp; build: Build }[] = [
  {
    match: /콜드브루|더치/,
    build: (c) => {
      const base = c.liquid * 0.3
      return {
        lines: [...iceLine(c), { item: '콜드브루 원액', amount: ml(base) }, { item: '물', amount: ml(c.liquid - base) }],
        tip: '원액 농도에 따라 원액:물 비율은 1:2~1:4 사이에서 달라져요.',
      }
    },
  },
  {
    match: /핸드드립|드립|브루잉/,
    build: (c) => ({
      lines: [
        { item: '원두', amount: '약 20g' },
        { item: '물', amount: '약 300ml (원두:물 = 1:15)' },
        ...(c.temp === 'ice' ? [{ item: '얼음', amount: '서버에 받아 급랭' }] : []),
      ],
      tip: '추출 시간 2분 30초~3분이 기준이에요.',
    }),
  },
  {
    match: /아인슈페너|비엔나/,
    build: (c) => ({
      lines: [...iceLine(c), shotLine(c), { item: '물', amount: ml(c.liquid * 0.6 - c.espresso) }, { item: '생크림', amount: ml(c.liquid * 0.3) }],
      tip: '크림은 흐를 정도(60~70%)로만 휘핑해요.',
    }),
  },
  {
    match: /플랫\s?화이트/,
    build: (c) => ({
      lines: [...iceLine(c), shotLine(c, '리스트레토'), { item: milkName(c), amount: ml(c.liquid - c.espresso) }],
      tip: '라떼보다 우유가 적고 거품이 얇아 커피 맛이 진해요.',
    }),
  },
  {
    match: /카푸치노/,
    build: (c) => ({
      lines: [...iceLine(c), shotLine(c), { item: milkName(c), amount: ml((c.liquid - c.espresso) * 0.7) }, { item: '우유 거품', amount: '1.5cm 이상' }],
    }),
  },
  {
    match: /모카|초코/,
    build: (c) => {
      const sauce = syrupFor(c.cup)
      return {
        lines: [...iceLine(c), { item: '초코 소스', amount: ml(sauce) }, shotLine(c), { item: milkName(c), amount: ml(c.liquid - c.espresso - sauce) }],
        tip: '소스를 샷에 먼저 녹인 뒤 우유를 부어요.',
      }
    },
  },
  {
    match: /마키아또|마끼아또|카라멜/,
    build: (c) => {
      const syrup = syrupFor(c.cup) - 10
      return {
        lines: [
          ...iceLine(c),
          { item: '바닐라 시럽', amount: ml(syrup) },
          { item: milkName(c), amount: ml(c.liquid - c.espresso - syrup) },
          shotLine(c),
          { item: '카라멜 드리즐', amount: '위에 한 바퀴' },
        ],
        tip: '샷을 마지막에 부어 층을 내요.',
      }
    },
  },
  {
    match: /바닐라|헤이즐넛|시럽|연유|돌체|달고나|토피넛/,
    build: (c) => {
      const syrup = syrupFor(c.cup)
      return {
        lines: [...iceLine(c), { item: '시럽', amount: `${ml(syrup)} (${syrup / 10}펌프)` }, shotLine(c), { item: milkName(c), amount: ml(c.liquid - c.espresso - syrup) }],
      }
    },
  },
  {
    match: /라떼|라테/,
    build: (c) => ({ lines: [...iceLine(c), shotLine(c), { item: milkName(c), amount: ml(c.liquid - c.espresso) }] }),
  },
  {
    match: /아메리카노|롱블랙/,
    build: (c) => ({
      lines: [...iceLine(c), shotLine(c), { item: c.temp === 'ice' ? '물' : '뜨거운 물', amount: ml(c.liquid - c.espresso) }],
      tip: c.temp === 'ice' ? '얼음 → 물 → 샷 순서로 담아요.' : '물을 먼저 받고 샷을 올리면 크레마가 살아요.',
    }),
  },
]

/** 메뉴 이름으로 표준 레시피를 추정한다. 해당하는 유형이 없으면 null */
export function standardRecipe(menuName: string, temp: Temp, cupMl?: number): Recipe | null {
  const name = menuName.replace(/\s+/g, '')
  const found = RECIPES.find((x) => x.match.test(name))
  if (!found) return null
  const cup = cupMl ?? DEFAULT_ML[temp]
  const shots = shotsFor(cup)
  const ctx: Ctx = {
    temp,
    cup,
    shots,
    espresso: shots * SHOT_ML,
    liquid: temp === 'ice' ? cup * (1 - ICE_RATIO) : cup * HOT_FILL,
  }
  return { cupMl: cup, assumedCup: cupMl == null, ...found.build(ctx) }
}
