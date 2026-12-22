/**
 * Personal nutrition tracker: daily needs, totals and gaps. Pure functions, no network:
 * the profile and the food log stay on the phone.
 *
 * Needs come from
 * - energy: FAO/WHO/UNU (2004) Human energy requirements (Tables 4.2, 4.3, 5.2, 5.3; sections 6.3, 7.2);
 * - vitamins and minerals: FAO/WHO (2001) Human vitamin and mineral requirements, Appendix 1
 *   (zinc at moderate, iron at 10 % bioavailability);
 * - protein: the same figures as the Protein Advisor;
 * - fibre: WHO (2023) guideline on carbohydrate intake.
 */
import { DEFAULT_NEED, memberNeed, type MemberKind } from '../consumer/household.ts'
import { FOODS, MEALS, NUTRIENT_ORDER, type Avoid, type Food, type FoodGroup, type NutrientId } from './foods.ts'

export type Sex = 'female' | 'male'
export type Activity = 'light' | 'moderate' | 'heavy'
export type Stage = 'none' | 'pregnancy_t1' | 'pregnancy_t2' | 'pregnancy_t3' | 'breastfeeding'
export type Health = 'none' | 'kidney' | 'other'

export interface Profile {
  name: string
  sex: Sex
  age: number
  kg?: number
  activity: Activity
  stage: Stage
  health: Health
  avoid: Avoid[]
}

/** Babies are fed differently (breast milk), so the tracker starts at two years. */
export const MIN_AGE = 2
export const MAX_AGE = 110

export type Totals = Record<NutrientId, number>
/** Daily need per nutrient; a missing one has no target for this person. */
export type Needs = Partial<Record<NutrientId, number>>

/** Average weight for an age (kg), from the notes to Appendix 1 of the FAO/WHO tables. */
export function referenceKg(age: number, sex: Sex) {
  if (age < 4) return 12.1
  if (age < 7) return 18.2
  if (age < 10) return 25.2
  if (age < 12) return sex === 'male' ? 33.4 : 34.8
  if (age < 19) return sex === 'male' ? 55.1 : 50.6
  return sex === 'male' ? 65 : 55
}

/** kcal a day at moderate activity, ages 2 to 17. */
const CHILD_KCAL: Record<Sex, number[]> = {
  male: [1129, 1252, 1360, 1467, 1573, 1692, 1830, 1978, 2150, 2341, 2548, 2770, 2990, 3178, 3322, 3410],
  female: [1047, 1156, 1241, 1330, 1428, 1554, 1698, 1854, 2006, 2149, 2276, 2379, 2449, 2491, 2503, 2503],
}
/** Resting energy = a × kg + b (Schofield), for 18–29, 30–59 and 60+ years. */
const BMR: Record<Sex, Array<[number, number]>> = {
  male: [[15.057, 692.2], [11.472, 873.1], [11.711, 587.7]],
  female: [[14.818, 486.6], [8.126, 845.6], [9.082, 658.5]],
}
/** Middle of each published activity range (1.40–1.69, 1.70–1.99, 2.00–2.40). */
const PAL: Record<Activity, number> = { light: 1.55, moderate: 1.85, heavy: 2.2 }
const STAGE_KCAL: Record<Stage, number> = { none: 0, pregnancy_t1: 85, pregnancy_t2: 285, pregnancy_t3: 475, breastfeeding: 505 }

function energyNeed(p: Profile, stage: Stage) {
  let kcal: number
  if (p.age < 18) {
    kcal = CHILD_KCAL[p.sex][Math.floor(p.age) - 2]
    if (p.age >= 6) kcal *= p.activity === 'light' ? 0.85 : p.activity === 'heavy' ? 1.15 : 1
  } else {
    const [a, b] = BMR[p.sex][p.age < 30 ? 0 : p.age < 60 ? 1 : 2]
    kcal = (a * (p.kg ?? referenceKg(p.age, p.sex)) + b) * PAL[p.activity]
  }
  return Math.round((kcal + STAGE_KCAL[stage]) / 10) * 10
}

const kindOf = (age: number): MemberKind => (age >= 60 ? 'older' : age >= 18 ? 'adult' : age >= 14 ? 'teen' : 'child')

function proteinNeed(p: Profile, stage: Stage) {
  if (stage === 'breastfeeding') return memberNeed({ kind: 'pregnant', kg: p.kg })
  if (stage !== 'none') return memberNeed({ kind: 'adult', kg: p.kg }, stage)
  const kind = kindOf(p.age)
  if (p.kg) return memberNeed({ kind, kg: p.kg })
  // Children differ too much for one figure: use the average weight for the age.
  return kind === 'child' ? memberNeed({ kind, kg: referenceKg(p.age, p.sex) }) : DEFAULT_NEED[kind]
}

/** Iron, zinc, calcium, vitamin A, folate, vitamin C by age and sex. */
function microNeeds(age: number, sex: Sex): [number, number, number, number, number, number] {
  const f = sex === 'female'
  if (age < 4) return [6, 4.1, 500, 400, 160, 30]
  if (age < 7) return [6, 5.1, 600, 450, 200, 30]
  if (age < 10) return [9, 5.6, 700, 500, 300, 35]
  if (age < 19) {
    // Girls need far more iron once periods start; the table has both figures for 10–14, we switch at 12.
    const iron = f ? (age < 12 ? 14 : age < 15 ? 33 : 31) : age < 15 ? 15 : 19
    return [iron, f ? 7.8 : 9.7, 1300, 600, 400, 40]
  }
  if (age < 51) return f ? [29, 4.9, 1000, 500, 400, 45] : [14, 7, 1000, 600, 400, 45]
  if (age < 65) return f ? [11, 4.9, 1300, 500, 400, 45] : [14, 7, 1000, 600, 400, 45]
  return f ? [11, 4.9, 1300, 600, 400, 45] : [14, 7, 1300, 600, 400, 45]
}

/** Pregnancy and breastfeeding apply to girls and women of child-bearing age only. */
export const canBePregnant = (p: Pick<Profile, 'sex' | 'age'>) => p.sex === 'female' && p.age >= 12 && p.age <= 55

export function dailyNeeds(p: Profile): Needs {
  // With kidney disease the usual figures can do harm: the doctor sets the limits.
  if (p.health === 'kidney') return {}
  const stage = canBePregnant(p) ? p.stage : 'none'
  const [iron, zinc, calcium, vita, folate, vitc] = microNeeds(p.age, p.sex)
  const needs: Needs = {
    kcal: energyNeed(p, stage),
    protein: proteinNeed(p, stage),
    fibre: p.age < 6 ? 15 : p.age < 10 ? 21 : 25,
    iron, zinc, calcium, vita, folate, vitc,
  }
  if (stage === 'breastfeeding') return { ...needs, iron: 15, zinc: 9.5, vita: 850, folate: 500, vitc: 70 }
  if (stage !== 'none') {
    // The tables give no iron figure in pregnancy: tablets are advised for everyone.
    delete needs.iron
    const t = stage === 'pregnancy_t1' ? 5.5 : stage === 'pregnancy_t2' ? 7 : 10
    return { ...needs, zinc: Math.max(t, zinc), calcium: Math.max(calcium, stage === 'pregnancy_t3' ? 1200 : 0), vita: 800, folate: 600, vitc: 55 }
  }
  return needs
}

/* ---------- Foods and dishes ---------- */

export interface Item {
  id: string
  en: string
  bn: string
  emoji: string
  group: FoodGroup
  grams: number
  unit_en: string
  unit_bn: string
  avoid: Avoid[]
  /** Nutrients in one serving. */
  serving: Totals
  /** Some part has a nutrient that was never measured, so the real amount is higher. */
  unmeasured: NutrientId[]
}

const foodById = new Map(FOODS.map((f) => [f.id, f]))
export const emptyTotals = (): Totals => Object.fromEntries(NUTRIENT_ORDER.map((k) => [k, 0])) as Totals

function toItem(x: Omit<Item, 'avoid' | 'serving' | 'unmeasured' | 'grams'>, parts: Array<[Food, number]>): Item {
  const serving = emptyTotals()
  const unmeasured = new Set<NutrientId>()
  for (const [food, g] of parts)
    NUTRIENT_ORDER.forEach((k, i) => {
      const v = food.per100[i]
      if (v === null) unmeasured.add(k)
      else serving[k] += (v * g) / 100
    })
  return {
    ...x,
    grams: parts.reduce((s, [, g]) => s + g, 0),
    avoid: [...new Set(parts.flatMap(([f]) => (f.avoid ? [f.avoid] : [])))],
    serving,
    unmeasured: [...unmeasured],
  }
}

export const ITEMS: Item[] = [
  ...MEALS.map(({ parts, ...m }) => toItem({ ...m, group: 'meal' }, parts.map(([id, g]) => [foodById.get(id)!, g]))),
  ...FOODS.map((f) => toItem({ id: f.id, en: f.en, bn: f.bn, emoji: f.emoji, group: f.group, unit_en: f.unit_en, unit_bn: f.unit_bn }, [[f, f.grams]])),
]
export const itemById = new Map(ITEMS.map((i) => [i.id, i]))

/* ---------- Log ---------- */

export interface Entry {
  id: string
  /** Servings, in steps of a half. */
  n: number
}

export function sumEntries(entries: Entry[]): Totals {
  const t = emptyTotals()
  for (const e of entries) {
    const item = itemById.get(e.id)
    if (item) for (const k of NUTRIENT_ORDER) t[k] += item.serving[k] * e.n
  }
  return t
}

/** Local calendar day, "2026-12-31". */
export const dayKey = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
export function shiftDay(key: string, by: number) {
  const [y, m, d] = key.split('-').map(Number)
  return dayKey(new Date(y, m - 1, d + by))
}

/** Average of the days that have anything logged, among the 7 days ending on `end`. */
export function weekAverage(log: Record<string, Entry[]>, end: string) {
  const days = Array.from({ length: 7 }, (_, i) => shiftDay(end, i - 6))
  const logged = days.filter((d) => log[d]?.length)
  const avg = emptyTotals()
  for (const d of logged) {
    const t = sumEntries(log[d])
    for (const k of NUTRIENT_ORDER) avg[k] += t[k] / logged.length
  }
  return { days, logged: logged.length, avg }
}

/* ---------- What is missing ---------- */

/** Below this share of the need a nutrient counts as low. */
export const LOW = 0.7
const GAP_NUTRIENTS: NutrientId[] = ['protein', 'iron', 'calcium', 'vita', 'vitc', 'folate', 'zinc', 'fibre']

/** Nutrients below LOW, the biggest gap first. Energy is left out: we never push people to eat more or less. */
export function gaps(totals: Totals, needs: Needs): NutrientId[] {
  const share = (k: NutrientId) => totals[k] / needs[k]!
  return GAP_NUTRIENTS.filter((k) => needs[k] && share(k) < LOW).sort((a, b) => share(a) - share(b))
}

/** Everyday, usually low-cost foods we are happy to suggest (we have no shop prices for most vegetables). */
const SUGGESTABLE = new Set([
  'lentils', 'mung', 'mashkalai', 'chickpeas', 'soybean', 'soya_chunks', 'peanut', 'egg', 'pangas', 'tilapia', 'milk', 'yogurt',
  'lal_shak', 'palong_shak', 'pui_shak', 'kolmi_shak', 'pumpkin', 'carrot', 'okra', 'bitter_gourd', 'cabbage', 'cauliflower',
  'tomato', 'guava', 'papaya', 'banana', 'orange',
])

export function suggestFoods(k: NutrientId, needs: Needs, avoid: Avoid[], count = 3): Array<{ item: Item; pct: number }> {
  const need = needs[k]
  if (!need) return []
  return ITEMS.filter((i) => SUGGESTABLE.has(i.id) && !i.avoid.some((a) => avoid.includes(a)))
    .map((item) => ({ item, pct: Math.round((item.serving[k] / need) * 100) }))
    .filter((s) => s.pct >= 5)
    .sort((a, b) => b.pct - a.pct)
    .slice(0, count)
}
