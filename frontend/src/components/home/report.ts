/** The figures behind the photo report. The written answer is given the same ones, so the two agree. */
import type { AdvisorReport, ScanResult } from '../../api.ts'
import { FOODS, MEALS, NUTRIENT_ORDER, type NutrientId } from '../track/foods.ts'
import { dailyNeeds, gaps, itemById, sumEntries, type Profile } from '../track/nutrition.ts'

/** Used until someone has entered their age and weight. */
export const TYPICAL: Profile = { name: '', sex: 'female', age: 30, activity: 'moderate', stage: 'none', health: 'none', avoid: [] }

const partsOf = new Map(MEALS.map((m) => [m.id, m.parts]))
const groupOf = new Map(FOODS.map((f) => [f.id, f.group]))
const isKhichuri = (id: string) => id.endsWith('_khichuri')
const stapleOf = (id: string) => partsOf.get(id)?.map(([f]) => f).find((f) => f === 'rice' || f === 'ruti')

/**
 * Counts each food once. A whole plate already holds its rice and dal, so those are not counted beside it, and a
 * second plate on the same rice adds only what the first one lacks (rice with fish + rice with egg = one plate of rice).
 */
export function countOnce(ids: string[]): string[] {
  const unique = [...new Set(ids)]
  const plateFor = new Map<string, string>()
  // Khichuri is the more exact name for rice and dal cooked together, so it wins over "rice with dal".
  for (const id of [...unique.filter(isKhichuri), ...unique]) {
    const staple = stapleOf(id)
    if (staple && !plateFor.has(staple)) plateFor.set(staple, id)
  }
  const out = unique.flatMap((id) => {
    const staple = stapleOf(id)
    const plate = staple && plateFor.get(staple)
    if (!plate || plate === id) return [id]
    if (isKhichuri(id)) return []
    return partsOf
      .get(id)!
      .filter(([f, g]) => f !== staple && (g >= 50 || f === 'soya_chunks') && !(isKhichuri(plate) && groupOf.get(f) === 'dal'))
      .map(([f]) => f)
  })
  const dishes = out.filter((id) => partsOf.has(id))
  const inside = (id: string, dish: string) => {
    const own = partsOf.get(id)
    if (!own) return partsOf.get(dish)!.some(([f]) => f === id)
    // A side dish, such as thin dal, is already there when the plate has at least as much of its main food.
    const [main, grams] = own[0]
    return Boolean(stapleOf(dish)) && !stapleOf(id) && partsOf.get(dish)!.some(([f, g]) => f === main && g >= grams)
  }
  return [...new Set(out)].filter((id) => !dishes.some((d) => d !== id && inside(id, d)))
}

/** The foods the report starts from. A menu is a list to choose from, so nothing on it is left out. */
export function foodsIn(scan: ScanResult): string[] {
  const ids = scan.items.map((i) => i.id).filter((id): id is string => id !== null && itemById.has(id))
  return scan.kind === 'menu' ? [...new Set(ids)] : countOnce(ids)
}

/** What the advisor is told about the picture. Undefined when there is no food to report on. */
export function advisorReport(scan: ScanResult, person: Profile): AdvisorReport | undefined {
  const foods = foodsIn(scan)
  if (!foods.length) return undefined
  // No figures for a menu, which is not one meal, or with kidney disease, where a doctor sets the limits.
  if (scan.kind === 'menu' || person.health === 'kidney') return { foods, need_pct: {}, low: [] }
  const needs = dailyNeeds(person)
  const totals = sumEntries(foods.map((id) => ({ id, n: 1 })))
  const need_pct: Partial<Record<NutrientId, number>> = {}
  for (const k of NUTRIENT_ORDER) if (needs[k]) need_pct[k] = Math.round((totals[k] / needs[k]!) * 100)
  return { foods, need_pct, low: gaps(totals, needs) }
}
