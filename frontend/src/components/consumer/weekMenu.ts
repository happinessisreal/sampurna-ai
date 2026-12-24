/**
 * The weekly menu: which dish is eaten at every meal, and exactly what that takes from the market.
 * The menu, the shopping list, the money check and the nutritionist's chart all read this one result,
 * so they cannot disagree. Pure functions, no network.
 */
import { FRUIT, FRUIT_G, MILK, MILK_G, SIDE_RICE_G, SIDE_VEG_G, VEG, effectiveMembers, type Nutrients, type Plan } from './household.ts'
import type { Ingredient, OptimizeResponse } from '../../types.ts'

export type Score = NonNullable<OptimizeResponse['score']>
export type Animal = 'fish' | 'egg' | 'chicken'
export interface Dish {
  id: string
  name_en: string
  name_bn: string
  kind: 'plant' | Animal
  /** Eaten with more rice, or with more ruti. */
  staple: 'white_rice' | 'wheat_atta'
  /** One serving, without the extra rice or ruti and the vegetables. */
  score: Score
  /** Chicken giving the same protein: cost (৳) and CO₂e (g). */
  chicken?: { cost: number; co2: number }
}

export interface Row {
  id: string
  grams: number
  cost: number
  verified: boolean
  /** Meals in the whole plan that use this food (0 = only a daily extra, such as fruit). */
  meals: number
}

export interface WeekMenu {
  /** week[day][meal]; a longer plan repeats these days. */
  week: Dish[][]
  /** How many times each day of the week is cooked in the whole plan. */
  repeats: number[]
  /** Bought with money left over, grams per person per day: fruit, milk, more vegetables, peanuts. */
  extras: Record<string, number>
  /** Everything to buy for the whole plan, heaviest first. */
  rows: Row[]
  cost: number
  /** The cheapest complete dish at every meal: the least a complete-protein plan can cost. */
  minCost: number
}

type Foods = Record<string, Ingredient | undefined>
type Grid = Array<Array<Dish | null>>

const LOOSE = { veg: VEG, fruit: FRUIT, milk: MILK } as const
export const isLoose = (id: string): id is keyof typeof LOOSE => id in LOOSE

/** Price per kg the plan uses for a food: the user's own price, else shop or TCB price. */
export function priceFor(plan: Plan, foods: Foods, id: string): number {
  if (plan.myPrices[id]) return plan.myPrices[id]
  if (isLoose(id)) return LOOSE[id].priceKg
  const f = foods[id]
  return !f ? 0 : plan.priceTier === 'tcb_subsidized' ? f.price_bdt_per_kg_tcb : f.price_bdt_per_kg_open
}

export function nutrientsOf(id: string, grams: number, foods: Foods): Nutrients {
  const f = foods[id]
  const v = isLoose(id)
    ? LOOSE[id]
    : f && {
        protein: f.protein_g_per_100g,
        carbs: f.carbs_g_per_100g,
        fat: f.fat_g_per_100g,
        fibre: f.fiber_g_per_100g,
        iron: f.iron_mg_per_100g,
        zinc: f.zinc_mg_per_100g,
      }
  if (!v) return { grams: 0, protein: 0, kcal: 0, iron: 0, zinc: 0, fibre: 0 }
  const k = grams / 100
  return {
    grams,
    protein: v.protein * k,
    kcal: (4 * (v.protein + v.carbs) + 9 * v.fat) * k,
    iron: v.iron * k,
    zinc: v.zinc * k,
    fibre: v.fibre * k,
  }
}

/** Grams served beside one serving of a dish: more rice or ruti, and vegetables. */
export function sidesOf(plan: Plan, dish: Dish): Array<[string, number]> {
  if (!plan.fullMeal) return []
  return [
    [dish.staple, plan.condition === 'diabetes' ? SIDE_RICE_G / 2 : SIDE_RICE_G],
    ['veg', SIDE_VEG_G],
  ]
}

/** In the order they are added; a food named twice becomes a bigger daily portion. */
const EXTRAS: Array<[string, number]> = [
  ['fruit', FRUIT_G],
  ['milk', MILK_G],
  ['veg', SIDE_VEG_G],
  ['fruit', FRUIT_G],
  ['peanut', 25],
]

export const slotKey = (day: number, meal: number) => `${day}-${meal}`
const ANIMALS: Animal[] = ['fish', 'chicken', 'egg']
export const wanted = (plan: Plan, a: Animal) => (a === 'fish' ? plan.fishMeals : a === 'egg' ? plan.eggMeals : plan.chickenMeals)

/** Put `count` meals of each animal food into the week, spread over the days, around the meals changed by hand. */
function place(grid: Grid, dishes: Dish[], count: Record<Animal, number>): Grid {
  const g = grid.map((d) => [...d])
  const days = g.length
  for (const kind of ANIMALS) {
    const dish = dishes.find((d) => d.kind === kind)
    if (!dish) continue
    let left = count[kind] - g.flat().filter((d) => d?.kind === kind).length
    while (left-- > 0) {
      let best: { d: number; m: number; s: number } | null = null
      for (let d = 0; d < days; d++) {
        const same = g.map((x, i) => (x.some((y) => y?.kind === kind) ? Math.min(Math.abs(i - d), days - Math.abs(i - d)) : 9))
        for (let m = 0; m < g[d].length; m++) {
          if (g[d][m]) continue
          const s =
            Math.min(4, ...same) -
            100 * g[d].filter((x) => x?.kind === kind).length -
            10 * g[d].filter((x) => x && x.kind !== 'plant').length -
            // Fish and chicken are lunch and dinner food; the first of three meals is breakfast.
            (g[d].length === 3 && m === 0 && kind !== 'egg' ? 50 : 0)
          if (!best || s > best.s) best = { d, m, s }
        }
      }
      if (!best) break
      g[best.d][best.m] = dish
    }
  }
  return g
}

/** Fill the free meals with plant dishes, repeating each as rarely as possible. */
function fill(grid: Grid, plants: Dish[]): Dish[][] {
  const used: Record<string, number> = {}
  let last = ''
  return grid.map((day) => {
    const out: Dish[] = []
    day.forEach((fixed, m) => {
      const breakfast = day.length === 3 && m === 0
      const cost = (p: Dish, i: number) =>
        10 * (used[p.id] ?? 0) +
        (out.some((x) => x.id === p.id) ? 50 : 0) +
        (last === p.id ? 20 : 0) +
        (breakfast && p.staple !== 'wheat_atta' && !p.id.includes('khichuri') ? 25 : 0) +
        i / 2
      const pick = fixed ?? plants.reduce((a, b, i) => (cost(b, i) < cost(a, plants.indexOf(a)) ? b : a), plants[0])
      used[pick.id] = (used[pick.id] ?? 0) + 1
      last = pick.id
      out.push(pick)
    })
    return out
  })
}

export function buildMenu(plan: Plan, dishes: Dish[], foods: Foods): WeekMenu | null {
  const limited = plan.condition === 'kidney'
  let plants = dishes.filter((d) => d.kind === 'plant')
  // Ruti has twice the protein of rice, which matters when protein is limited.
  if (limited && plants.some((d) => d.staple === 'white_rice')) plants = plants.filter((d) => d.staple === 'white_rice')
  if (!plants.length || plan.days < 1) return null

  const people = effectiveMembers(plan).length
  const price = (id: string) => priceFor(plan, foods, id)
  const sideCost = (d: Dish) => sidesOf(plan, d).reduce((s, [id, g]) => s + (g / 1000) * price(id), 0)
  const costOf = Object.fromEntries(dishes.map((d) => [d.id, d.score.cost_bdt + sideCost(d)]))
  plants = [...plants].sort((a, b) => costOf[a.id] - costOf[b.id])

  const days = Math.min(7, plan.days)
  const repeats = Array.from({ length: days }, (_, d) => Math.floor((plan.days - 1 - d) / 7) + 1)
  const extraCost = (x: Record<string, number>) =>
    plan.days * people * Object.entries(x).reduce((s, [id, g]) => s + (g / 1000) * price(id), 0)
  const total = (week: Dish[][], x: Record<string, number> = {}) =>
    week.reduce((s, day, d) => s + repeats[d] * people * day.reduce((c, dish) => c + costOf[dish.id], 0), 0) + extraCost(x)

  const byId = new Map(dishes.map((d) => [d.id, d]))
  const start: Grid = Array.from({ length: days }, (_, d) =>
    Array.from({ length: plan.mealsPerDay }, (_, m) => byId.get(plan.swaps[slotKey(d, m)] ?? '') ?? null)
  )
  const slots = days * plan.mealsPerDay
  const has = (a: Animal) => dishes.some((d) => d.kind === a)
  const count = Object.fromEntries(
    ANIMALS.map((a) => [a, has(a) ? Math.min(slots, Math.round(((wanted(plan, a) ?? 0) * days) / 7)) : 0])
  ) as Record<Animal, number>
  // Daily foods picked by hand always go in, unless the person avoids them.
  const avoided = (id: string) =>
    plan.excludeIds.includes(id) || plan.avoidAllergens.some((a) => a === id || foods[id]?.allergens.includes(a))
  const daily = Object.fromEntries(Object.entries(plan.daily).filter(([id]) => (isLoose(id) || foods[id]) && !avoided(id)))
  let extras: Record<string, number> = { ...daily }

  let week = fill(place(start, dishes, count), plants)
  if (total(week, extras) > plan.budget) {
    // Little money: take turns between as many of the cheaper dishes as fit. Fewer than three gets dull, so then
    // it is the cheapest dish everywhere, with as much variety as still fits.
    const varied = week
    for (let k = plants.length - 1; k >= 3 && total(week, extras) > plan.budget; k--) week = fill(place(start, dishes, count), plants.slice(0, k))
    if (total(week, extras) > plan.budget) {
      week = place(start, dishes, count).map((day) => day.map((d) => d ?? plants[0]))
      let sum = total(week, extras)
      // Not even that fits: show the cheapest few dishes in turn. Nobody eats one dish at all 14 meals.
      if (sum > plan.budget) week = fill(place(start, dishes, count), plants.slice(0, 4))
      else week = week.map((day, d) =>
        day.map((dish, m) => {
          const extra = repeats[d] * people * (costOf[varied[d][m].id] - costOf[dish.id])
          if (extra <= 0 || sum + extra > plan.budget) return dish
          sum += extra
          return varied[d][m]
        })
      )
    }
  } else if (!limited) {
    // Money left: add egg, fish and chicken in turn, with something from EXTRAS between the rounds,
    // as long as the whole week still fits.
    const auto = ANIMALS.filter((a) => wanted(plan, a) === null && has(a))
    const most = Math.ceil(slots * 0.36)
    const animalsMost = Math.ceil(slots * 0.85)
    const more = EXTRAS.filter(
      ([id]) =>
        plan.fullMeal &&
        !avoided(id) &&
        !(id in daily) &&
        // Peanuts are a choking risk for small children.
        !(id === 'peanut' && effectiveMembers(plan).some((m) => m.kind === 'child'))
    )
    const accept = (w: Dish[][], x: Record<string, number>) => {
      if (total(w, x) > plan.budget) return false
      week = w
      extras = x
      return true
    }
    for (let round = 0; round < Math.max(most, EXTRAS.length); round++) {
      for (const kind of ['egg', 'fish', 'chicken'] as const) {
        if (!auto.includes(kind) || count[kind] >= most || count.egg + count.fish + count.chicken >= animalsMost) continue
        const next = { ...count, [kind]: count[kind] + 1 }
        if (accept(fill(place(start, dishes, next), plants), extras)) Object.assign(count, next)
      }
      const x = more[round]
      if (x) accept(week, { ...extras, [x[0]]: (extras[x[0]] ?? 0) + x[1] })
    }
  }

  // The shopping list is the menu, added up.
  const acc = new Map<string, Row>()
  const add = (id: string, grams: number, cost: number, verified: boolean, meals: number) => {
    const r = acc.get(id) ?? { id, grams: 0, cost: 0, verified: true, meals: 0 }
    acc.set(id, { id, grams: r.grams + grams, cost: r.cost + cost, verified: r.verified && verified, meals: r.meals + meals })
  }
  week.forEach((day, d) =>
    day.forEach((dish) => {
      const n = repeats[d] * people
      const inDish = new Set(dish.score.items.map((i) => i.id))
      for (const i of dish.score.items) add(i.id, i.grams * n, i.cost_bdt * n, i.verified, repeats[d])
      for (const [id, g] of sidesOf(plan, dish))
        add(id, g * n, (g / 1000) * price(id) * n, foods[id]?.verified ?? false, inDish.has(id) ? 0 : repeats[d])
    })
  )
  const n = plan.days * people
  for (const [id, g] of Object.entries(extras)) add(id, g * n, (g / 1000) * price(id) * n, foods[id]?.verified ?? false, 0)
  const rows = [...acc.values()].sort((a, b) => b.grams - a.grams)
  return {
    week,
    repeats,
    extras,
    rows,
    cost: rows.reduce((s, r) => s + r.cost, 0),
    minCost: plan.days * plan.mealsPerDay * people * costOf[(plants.find((d) => d.score.is_complete_protein) ?? plants[0]).id] + extraCost(daily),
  }
}

/** Meals a week with each animal food, for "fish 4 times, egg 5 times". */
export const animalCounts = (menu: WeekMenu) =>
  Object.fromEntries(ANIMALS.map((a) => [a, menu.week.flat().filter((d) => d.kind === a).length])) as Record<Animal, number>

/** What one person with an average portion gets a day. */
export function averageDay(plan: Plan, menu: WeekMenu, foods: Foods): Nutrients {
  const people = Math.max(1, effectiveMembers(plan).length)
  return menu.rows
    .map((r) => nutrientsOf(r.id, r.grams / plan.days / people, foods))
    .reduce((a, b) => ({
      grams: a.grams + b.grams,
      protein: a.protein + b.protein,
      kcal: a.kcal + b.kcal,
      iron: a.iron + b.iron,
      zinc: a.zinc + b.zinc,
      fibre: a.fibre + b.fibre,
    }))
}
