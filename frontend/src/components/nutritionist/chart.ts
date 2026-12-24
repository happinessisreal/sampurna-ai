/**
 * The diet chart a nutritionist checks: what each food gives, automatic checks, and the frozen copy
 * that is stored when it is approved. Pure functions, no network.
 */
import type { Condition } from '../../api.ts'
import type { Ingredient } from '../../types.ts'
import {
  DAILY_NEEDS,
  MAX_KG,
  MIN_KG,
  PLAN_SHARE,
  conditionFor,
  effectiveMembers,
  householdNeed,
  memberLabel,
  memberNeed,
  portionFactor,
  type Nutrients,
  type Plan,
} from '../consumer/household.ts'
import { nutrientsOf, sidesOf, type Dish, type WeekMenu } from '../consumer/weekMenu.ts'

type Foods = Record<string, Ingredient | undefined>
export type Needs = Omit<Nutrients, 'grams'>
export const COLUMNS = ['protein', 'kcal', 'iron', 'zinc', 'fibre'] as const

export interface FoodRow {
  id: string
  n: Nutrients
}
export interface FoodTable {
  rows: FoodRow[]
  total: Nutrients
  needs: Needs
}

/** Daily needs of one person in the plan. With kidney disease the protein figure is a limit. */
function needsOf(plan: Plan, i: number): Needs {
  const members = effectiveMembers(plan)
  const m = members[i]
  const cond = conditionFor(members, m, plan.condition)
  const base = DAILY_NEEDS[m.kind]
  return { ...base, iron: cond === 'anaemia' ? base.iron * 1.5 : base.iron, protein: memberNeed(m, cond) }
}

/** Each food in the chart, per day, for one person (their share of the pot) and what it adds to their needs. */
export function foodTable(plan: Plan, menu: WeekMenu, foods: Foods, person: number): FoodTable {
  const members = effectiveMembers(plan)
  const i = Math.min(person, members.length - 1)
  const share = portionFactor(members[i], members, plan.condition) / members.length / plan.days
  const rows = menu.rows.map((r) => ({ id: r.id, n: nutrientsOf(r.id, r.grams * share, foods) }))
  const total: Nutrients = { grams: 0, protein: 0, kcal: 0, iron: 0, zinc: 0, fibre: 0 }
  for (const r of rows) for (const k of Object.keys(total) as Array<keyof Nutrients>) total[k] += r.n[k]
  return { rows, total, needs: needsOf(plan, i) }
}

export interface Check {
  level: 'ok' | 'warn' | 'danger'
  en: string
  bn: string
}

/** Things worth a look before approving. They never approve or refuse a chart by themselves. */
export function checksFor(plan: Plan, menu: WeekMenu, foods: Foods): Check[] {
  const members = effectiveMembers(plan)
  const out: Check[] = []
  const add = (level: Check['level'], en: string, bn: string) => out.push({ level, en, bn })
  const dg = (v: number) => Math.round(v).toLocaleString('bn-BD')
  members.forEach((m, i) => {
    const t = foodTable(plan, menu, foods, i)
    const [en, bn] = [memberLabel(members, i, 'en'), memberLabel(members, i, 'bn')]
    const pct = (k: keyof Needs) => (t.total[k] / t.needs[k]) * 100
    const p = pct('protein')
    const grams = `${Math.round(t.total.protein)} / ${t.needs.protein} g`
    const gramsBn = `${dg(t.total.protein)} / ${dg(t.needs.protein)} গ্রাম`
    if (conditionFor(members, m, plan.condition) === 'kidney') {
      if (t.total.protein > t.needs.protein + 0.5) add('danger', `${en}: over the kidney protein limit (${grams})`, `${bn}: কিডনি রোগের প্রোটিন-সীমার বেশি (${gramsBn})`)
      else add('ok', `${en}: inside the kidney protein limit (${grams})`, `${bn}: কিডনি রোগের প্রোটিন-সীমার মধ্যে (${gramsBn})`)
    } else if (p < PLAN_SHARE * 100 - 5) add('warn', `${en}: low protein from these meals, ${Math.round(p)}% of the need (${grams})`, `${bn}: এই বেলাগুলোতে প্রোটিন কম, চাহিদার ${dg(p)}% (${gramsBn})`)
    else add('ok', `${en}: protein ${Math.round(p)}% of the need (${grams})`, `${bn}: প্রোটিন চাহিদার ${dg(p)}% (${gramsBn})`)
    const iron = Math.round(pct('iron'))
    if (conditionFor(members, m, plan.condition) === 'anaemia') {
      const mg = `${Math.round(t.total.iron)} / ${Math.round(t.needs.iron)} mg`
      const mgBn = `${dg(t.total.iron)} / ${dg(t.needs.iron)} মিগ্রা`
      // These meals are meant to give about 60% of the day. Less iron than that is too little to pass by unnoticed.
      if (iron < 100)
        add(iron < PLAN_SHARE * 100 ? 'danger' : 'warn', `${en} has anaemia: iron is only ${iron}% of the raised need (${mg}). Add an iron-rich food or cover it another way`, `${bn}: রক্তস্বল্পতা আছে, অথচ আয়রন বাড়তি চাহিদার মাত্র ${dg(iron)}% (${mgBn})। আয়রনসমৃদ্ধ খাবার যোগ করুন বা অন্যভাবে পূরণ করুন`)
      else add('ok', `${en} has anaemia: iron meets the raised need (${mg})`, `${bn}: রক্তস্বল্পতা আছে, আয়রন বাড়তি চাহিদা পূরণ করে (${mgBn})`)
    } else if (iron < 50) add('warn', `${en}: iron only ${iron}% of the need`, `${bn}: আয়রন চাহিদার মাত্র ${dg(iron)}%`)
  })
  // One line for everybody, so that it does not bury the other warnings.
  const noKg = members.map((m, i) => (!m.kg || m.kg < MIN_KG || m.kg > MAX_KG ? i : -1)).filter((i) => i >= 0)
  const names = (lang: 'en' | 'bn') => noKg.map((i) => memberLabel(members, i, lang)).join(', ')
  if (noKg.length) add('warn', `${names('en')}: no weight given, so a typical need is used`, `${names('bn')}: ওজন দেওয়া নেই, তাই গড় চাহিদা ধরা হয়েছে`)
  if (menu.rows.some((r) => r.id === 'peanut') && members.some((m) => m.kind === 'child'))
    add('warn', 'Peanuts in the chart and a child eats from it: whole peanuts can choke small children', 'তালিকায় চিনাবাদাম আছে, শিশুও খাবে: আস্ত বাদাম ছোট শিশুর গলায় আটকাতে পারে')
  if (menu.cost > plan.budget + 0.5)
    add('warn', `Costs ৳${Math.round(menu.cost)}, over the budget of ৳${Math.round(plan.budget)}`, `খরচ ৳${dg(menu.cost)}, বাজেট ৳${dg(plan.budget)}-এর বেশি`)
  else add('ok', `Costs ৳${Math.round(menu.cost)} of ৳${Math.round(plan.budget)}`, `খরচ ৳${dg(menu.cost)}, বাজেট ৳${dg(plan.budget)}`)
  return out.sort((a, b) => ['danger', 'warn', 'ok'].indexOf(a.level) - ['danger', 'warn', 'ok'].indexOf(b.level))
}

/** What was approved, frozen: later price or recipe changes cannot alter it. */
export interface Chart {
  v: 1
  condition: Condition
  people: Array<{ en: string; bn: string; need: number }>
  days: number
  budget: number
  avoid: string[]
  /** Dish ids by day and meal; a longer plan repeats these days. */
  week: string[][]
  /** Amounts are per average portion, uncooked, with the rice or ruti and vegetables. */
  dishes: Record<string, { name_en: string; name_bn: string; kind: Dish['kind']; items: Array<[string, number]> }>
  /** Eaten every day beside the meals, grams per person. */
  daily: Array<[string, number]>
  /** Everything to buy for all the days. */
  rows: Array<{ id: string; grams: number; cost: number }>
  cost: number
  /** Average person, per day. */
  gives: Nutrients
  needs: Needs
}

const round = (v: number, d = 1) => Math.round(v * 10 ** d) / 10 ** d

export function buildChart(plan: Plan, menu: WeekMenu, foods: Foods): Chart {
  const members = effectiveMembers(plan)
  const tables = members.map((_, i) => foodTable(plan, menu, foods, i))
  const mean = (f: (t: FoodTable) => number) => round(tables.reduce((s, t) => s + f(t), 0) / tables.length)
  const dishes: Chart['dishes'] = {}
  for (const d of menu.week.flat()) {
    if (dishes[d.id]) continue
    const amounts = new Map(d.score.items.map((i) => [i.id, i.grams]))
    for (const [id, g] of sidesOf(plan, d)) amounts.set(id, (amounts.get(id) ?? 0) + g)
    dishes[d.id] = { name_en: d.name_en, name_bn: d.name_bn, kind: d.kind, items: [...amounts].map(([id, g]) => [id, round(g)]) }
  }
  return {
    v: 1,
    condition: plan.condition,
    people: members.map((m, i) => ({
      en: memberLabel(members, i, 'en'),
      bn: memberLabel(members, i, 'bn'),
      need: householdNeed([m], conditionFor(members, m, plan.condition)),
    })),
    days: plan.days,
    budget: plan.budget,
    avoid: plan.avoidAllergens,
    week: menu.week.map((day) => day.map((d) => d.id)),
    dishes,
    daily: Object.entries(menu.extras),
    rows: menu.rows.map((r) => ({ id: r.id, grams: round(r.grams), cost: round(r.cost, 2) })),
    cost: round(menu.cost, 2),
    gives: {
      grams: mean((t) => t.total.grams),
      protein: mean((t) => t.total.protein),
      kcal: mean((t) => t.total.kcal),
      iron: mean((t) => t.total.iron),
      zinc: mean((t) => t.total.zinc),
      fibre: mean((t) => t.total.fibre),
    },
    needs: {
      protein: mean((t) => t.needs.protein),
      kcal: mean((t) => t.needs.kcal),
      iron: mean((t) => t.needs.iron),
      zinc: mean((t) => t.needs.zinc),
      fibre: mean((t) => t.needs.fibre),
    },
  }
}
