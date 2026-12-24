/**
 * Protein Advisor maths and meal-plan helpers shared by the consumer planner
 * and the nutritionist's client planner.
 */
import type { Condition } from '../../api'
import type { PriceTier } from '../../types'

export type MemberKind = 'adult' | 'teen' | 'child' | 'older' | 'pregnant'

export interface Member {
  kind: MemberKind
  /** Body weight in kg; optional (used by nutritionists for an exact figure). */
  kg?: number
  /** Optional name, e.g. "Mother" or "Rafi". */
  name?: string
}

export interface Plan {
  members: Member[]
  days: number
  mealsPerDay: number
  budget: number
  priceTier: PriceTier
  avoidAllergens: string[]
  excludeIds: string[]
  myPrices: Record<string, number>
  /** Add rice (or ruti) and vegetables so each day is a whole meal, not just the protein dish. */
  fullMeal: boolean
  /** Meals a week with fish, egg or chicken. null = as many as the budget allows. */
  fishMeals: number | null
  eggMeals: number | null
  chickenMeals: number | null
  /** Meals changed by hand: "day-meal" (from 0) to a dish id. */
  swaps: Record<string, string>
  /** Foods eaten every day beside the meals, grams per person: chosen by a nutritionist. */
  daily: Record<string, number>
  /** Foods to buy that came from a photo report (tracker food ids). */
  fromPhoto: string[]
  /** Foods already at home: left off the shopping list. */
  pantry: string[]
  /** Nutritionist: health condition of the client (first person). */
  condition: Condition
  /** Canteen / school mode: head-counts per group instead of named people. */
  counts?: Partial<Record<MemberKind, number>>
}

export const KINDS: Array<{ kind: MemberKind; one_en: string; en: string; bn: string; note_en: string; note_bn: string }> = [
  { kind: 'adult', one_en: 'Adult', en: 'Adults', bn: 'প্রাপ্তবয়স্ক', note_en: '18–59 years', note_bn: '১৮–৫৯ বছর' },
  { kind: 'teen', one_en: 'Teenager', en: 'Teenagers', bn: 'কিশোর-কিশোরী', note_en: '14–17 years', note_bn: '১৪–১৭ বছর' },
  { kind: 'child', one_en: 'Child', en: 'Children', bn: 'শিশু', note_en: '4–13 years', note_bn: '৪–১৩ বছর' },
  { kind: 'older', one_en: 'Older adult', en: 'Older adults', bn: 'বয়স্ক', note_en: '60+ years', note_bn: '৬০+ বছর' },
  { kind: 'pregnant', one_en: 'Pregnant', en: 'Pregnant / breastfeeding', bn: 'গর্ভবতী / স্তন্যদানকারী', note_en: 'Needs extra protein', note_bn: 'বেশি প্রোটিন লাগে' },
]

/** Typical daily protein need (g) when the weight is not known. */
export const DEFAULT_NEED: Record<MemberKind, number> = { adult: 50, teen: 45, child: 25, older: 55, pregnant: 70 }
/** Grams of protein per kg of body weight per day (FAO/WHO 2007 safe levels, rounded). */
export const PER_KG: Record<MemberKind, number> = { adult: 0.8, teen: 0.85, child: 0.95, older: 1.0, pregnant: 1.1 }

/** Extra daily protein in pregnancy by trimester (WHO/FAO 2007): +1, +10, +31 g. */
const TRIMESTER_EXTRA: Partial<Record<Condition, number>> = { pregnancy_t1: 1, pregnancy_t2: 10, pregnancy_t3: 31 }

/** Body weights the calculator accepts; anything else is treated as not given. */
export const MIN_KG = 10
export const MAX_KG = 200

export function memberNeed(m: Member, condition: Condition = 'none') {
  const kg = m.kg && m.kg >= MIN_KG && m.kg <= MAX_KG ? m.kg : 0
  if (condition === 'kidney') return Math.round((kg || 55) * 0.6)
  const extra = TRIMESTER_EXTRA[condition]
  if (extra !== undefined) return Math.round((kg ? kg * 0.8 : 50) + extra)
  return kg ? Math.round(kg * PER_KG[m.kind]) : DEFAULT_NEED[m.kind]
}

/** The condition applies to the client: the first person in the list. */
export const conditionFor = (members: Member[], m: Member, condition: Condition) =>
  members[0] === m ? condition : 'none'

export const householdNeed = (members: Member[], condition: Condition = 'none') =>
  members.reduce((s, m) => s + memberNeed(m, conditionFor(members, m, condition)), 0)

/** Everyone in the plan: named people, or head-counts in canteen mode. */
export function effectiveMembers(plan: Plan): Member[] {
  if (!plan.counts) return plan.members
  return KINDS.flatMap((k) => Array.from({ length: Math.max(0, plan.counts?.[k.kind] ?? 0) }, () => ({ kind: k.kind })))
}

/**
 * Protein each person should get from one planned meal. The rest of the day's
 * protein comes from rice, vegetables and other food, so the plan covers ~60 %.
 */
export const PLAN_SHARE = 0.6
export function proteinPerMeal(plan: Plan) {
  const members = effectiveMembers(plan)
  const people = Math.max(1, members.length)
  const meals = Math.max(1, plan.mealsPerDay)
  const need = householdNeed(members, plan.condition) / people
  let perMeal = (need * PLAN_SHARE) / meals
  if (plan.condition === 'kidney') {
    // Here the figure is a limit, not a goal: the rice and vegetables count towards it too.
    perMeal = Math.min(perMeal, (need * KIDNEY_SHARE) / meals - sideProteinPerMeal(plan))
  }
  return Math.min(40, Math.max(5, Math.round(perMeal)))
}

/** With kidney disease the whole plan stays at or below this share of the daily protein limit. */
const KIDNEY_SHARE = 0.9
/** Protein (g) in the rice and vegetables of one meal; rice has 7.1 g per 100 g. */
const sideProteinPerMeal = (plan: Plan) => (plan.fullMeal ? (SIDE_RICE_G * 7.1 + SIDE_VEG_G * VEG.protein) / 100 : 0)

/** Percent of the daily need that the planned dishes really give (portions have a smallest and largest size). */
export function planSharePct(plan: Plan) {
  const members = effectiveMembers(plan)
  const need = householdNeed(members, plan.condition)
  return need > 0 ? Math.round((proteinPerMeal(plan) * plan.mealsPerDay * members.length * 100) / need) : 0
}

/** The same plan and spending rate for one week: the Advisor always asks about a week. */
export const toWeek = (p: Plan): Plan =>
  p.days === 7 ? p : { ...p, days: 7, budget: Math.round((p.budget * 7) / Math.max(1, p.days) / 10) * 10 }

/** "a week" or "for 30 days", to follow an amount of money. */
export const periodEn = (days: number) => (days === 7 ? 'a week' : `for ${days} days`)
export const periodBn = (days: number) => (days === 7 ? 'সপ্তাহে' : `${days.toLocaleString('bn-BD')} দিনে`)

export const DEFAULT_PLAN: Plan = {
  members: [{ kind: 'adult' }, { kind: 'adult' }, { kind: 'child' }, { kind: 'child' }],
  days: 7,
  mealsPerDay: 2,
  budget: 1000,
  priceTier: 'open_market',
  avoidAllergens: [],
  excludeIds: [],
  myPrices: {},
  fullMeal: true,
  fishMeals: null,
  eggMeals: null,
  chickenMeals: null,
  swaps: {},
  daily: {},
  fromPhoto: [],
  pantry: [],
  condition: 'none',
}

const between = (v: unknown, lo: number, hi: number, otherwise: number) =>
  typeof v === 'number' && Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : otherwise
const strings = (v: unknown) => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : [])
const mapOf = <T>(v: unknown, ok: (x: unknown) => boolean) =>
  Object.fromEntries(Object.entries(v && typeof v === 'object' ? v : {}).filter(([, x]) => ok(x))) as Record<string, T>
const isAmount = (x: unknown) => typeof x === 'number' && x > 0 && x < 1e6

/** A saved, shared or sent-in plan: brought up to date with today's fields, with anything unusable left out. */
export function readPlan(raw: unknown): Plan {
  const { eggsPerWeek, fishPerWeek, ...p } = (raw && typeof raw === 'object' ? raw : {}) as Partial<Plan> & { eggsPerWeek?: number; fishPerWeek?: number }
  const members = (Array.isArray(p.members) ? p.members : [])
    .filter((m) => m && KINDS.some((k) => k.kind === m.kind))
    .slice(0, 50)
    .map((m) => ({ kind: m.kind, ...(typeof m.kg === 'number' ? { kg: m.kg } : {}), ...(typeof m.name === 'string' ? { name: m.name.slice(0, 80) } : {}) }))
  const meals = (v: unknown) => (typeof v === 'number' ? Math.round(between(v, 0, 21, 0)) : null)
  const plan: Plan = {
    ...DEFAULT_PLAN,
    // Older plans counted eggs and fish beside the menu, and 0 was only the default: let the budget decide.
    ...(eggsPerWeek ? { eggMeals: eggsPerWeek } : {}),
    ...(fishPerWeek ? { fishMeals: fishPerWeek } : {}),
    ...p,
  }
  const { counts, ...rest } = plan
  return {
    ...rest,
    ...(counts && typeof counts === 'object' ? { counts: mapOf<number>(counts, isAmount) } : {}),
    members: members.length ? members : DEFAULT_PLAN.members,
    days: Math.round(between(plan.days, 1, 60, 7)),
    mealsPerDay: Math.round(between(plan.mealsPerDay, 1, 3, 2)),
    budget: between(plan.budget, 0, 1e8, DEFAULT_PLAN.budget),
    priceTier: plan.priceTier === 'tcb_subsidized' ? 'tcb_subsidized' : 'open_market',
    avoidAllergens: strings(plan.avoidAllergens),
    excludeIds: strings(plan.excludeIds),
    pantry: strings(plan.pantry),
    fromPhoto: strings(plan.fromPhoto),
    myPrices: mapOf(plan.myPrices, isAmount),
    daily: mapOf(plan.daily, isAmount),
    swaps: mapOf(plan.swaps, (x) => typeof x === 'string'),
    fishMeals: meals(plan.fishMeals),
    eggMeals: meals(plan.eggMeals),
    chickenMeals: meals(plan.chickenMeals),
    condition: CONDITIONS.some((c) => c.id === plan.condition) ? plan.condition : 'none',
  }
}

export function loadPlan(key: string): Plan {
  try {
    const raw = localStorage.getItem(key)
    if (raw) return readPlan(JSON.parse(raw))
    // One-time migration from the earlier "number of people" planner.
    const old = localStorage.getItem('sampurna.homePlan.v2')
    if (old && key === CONSUMER_KEY) {
      const o = JSON.parse(old) as { people?: number } & Partial<Plan>
      const people = Math.max(1, Math.min(50, o.people ?? 4))
      return {
        ...DEFAULT_PLAN,
        days: o.days ?? DEFAULT_PLAN.days,
        mealsPerDay: o.mealsPerDay ?? DEFAULT_PLAN.mealsPerDay,
        budget: o.budget ?? DEFAULT_PLAN.budget,
        priceTier: o.priceTier ?? DEFAULT_PLAN.priceTier,
        avoidAllergens: o.avoidAllergens ?? [],
        excludeIds: o.excludeIds ?? [],
        myPrices: o.myPrices ?? {},
        members: Array.from({ length: people }, () => ({ kind: 'adult' as const })),
      }
    }
  } catch {
    /* unreadable storage */
  }
  return DEFAULT_PLAN
}

export const CONSUMER_KEY = 'sampurna.homePlan.v3'
/** The visitor's own plan, kept while they look at a shared one. */
export const OWN_PLAN_KEY = 'sampurna.homePlan.own'
export const CLIENT_KEY = 'sampurna.clientPlan.v1'

/** Protein Advisor answers that are not part of the plan itself. */
export interface AdvisorState {
  /** The person finished the Advisor at least once. */
  done: boolean
  /** A family, or one person (a student, someone living alone or in a mess). */
  who: 'family' | 'self'
}
export const ADVISOR_KEY = 'sampurna.advisor.v1'

export function loadAdvisor(): AdvisorState {
  try {
    const raw = localStorage.getItem(ADVISOR_KEY)
    if (raw) return { done: false, who: 'family', ...(JSON.parse(raw) as Partial<AdvisorState>) }
  } catch {
    /* unreadable storage */
  }
  return { done: false, who: 'family' }
}

export function savePlanAndAdvisor(plan: Plan, advisor: AdvisorState) {
  try {
    localStorage.setItem(CONSUMER_KEY, JSON.stringify(plan))
    localStorage.setItem(ADVISOR_KEY, JSON.stringify(advisor))
  } catch {
    /* storage unavailable */
  }
}

/** Approximate daily reference intakes (FAO/WHO and BIRDEM-style values, rounded). Not medical advice. */
export const DAILY_NEEDS: Record<MemberKind, { kcal: number; iron: number; zinc: number; fibre: number }> = {
  adult: { kcal: 2200, iron: 14, zinc: 10, fibre: 30 },
  teen: { kcal: 2400, iron: 15, zinc: 11, fibre: 30 },
  child: { kcal: 1600, iron: 10, zinc: 7, fibre: 20 },
  older: { kcal: 1900, iron: 10, zinc: 10, fibre: 25 },
  pregnant: { kcal: 2500, iron: 27, zinc: 11, fibre: 30 },
}

/** "Mother", or "Adult 1", "Child 2" … when no name was given. */
export function memberLabel(members: Member[], i: number, lang: 'bn' | 'en') {
  const m = members[i]
  if (m.name?.trim()) return m.name.trim()
  const k = KINDS.find((x) => x.kind === m.kind)!
  const nth = members.slice(0, i + 1).filter((x) => x.kind === m.kind).length
  const single = lang === 'bn' ? k.bn : k.one_en
  return `${single} ${lang === 'bn' ? nth.toLocaleString('bn-BD') : nth}`
}

/** Each person's share of the pot: bigger needs get a bigger bowl. Factors average 1. */
export function portionFactor(m: Member, members: Member[], condition: Condition = 'none') {
  const avg = householdNeed(members, condition) / Math.max(1, members.length)
  return avg > 0 ? memberNeed(m, conditionFor(members, m, condition)) / avg : 1
}

export const CONDITIONS: Array<{ id: Condition; en: string; bn: string; note_en: string; note_bn: string }> = [
  { id: 'none', en: 'No condition', bn: 'কোনো রোগ নেই', note_en: '', note_bn: '' },
  { id: 'anaemia', en: 'Anaemia', bn: 'রক্তস্বল্পতা', note_en: 'Iron target raised by half; eat with lemon or other vitamin C, not with tea.', note_bn: 'আয়রনের লক্ষ্য দেড় গুণ; লেবু বা ভিটামিন সি-সহ খান, চায়ের সাথে নয়।' },
  { id: 'diabetes', en: 'Diabetes', bn: 'ডায়াবেটিস', note_en: 'White rice left out of recipes; half the rice in the full meal.', note_bn: 'রেসিপিতে সাদা চাল বাদ; পূর্ণ খাবারে ভাত অর্ধেক।' },
  { id: 'kidney', en: 'Kidney disease', bn: 'কিডনি রোগ', note_en: 'Protein limited to 0.6 g per kg. Confirm with the treating doctor.', note_bn: 'প্রোটিন কেজিপ্রতি ০.৬ গ্রামে সীমিত। চিকিৎসকের সাথে নিশ্চিত করুন।' },
  { id: 'pregnancy_t1', en: 'Pregnancy, 1st trimester', bn: 'গর্ভাবস্থা, ১ম তিন মাস', note_en: '+1 g protein a day.', note_bn: 'দিনে +১ গ্রাম প্রোটিন।' },
  { id: 'pregnancy_t2', en: 'Pregnancy, 2nd trimester', bn: 'গর্ভাবস্থা, ২য় তিন মাস', note_en: '+10 g protein a day.', note_bn: 'দিনে +১০ গ্রাম প্রোটিন।' },
  { id: 'pregnancy_t3', en: 'Pregnancy, 3rd trimester', bn: 'গর্ভাবস্থা, ৩য় তিন মাস', note_en: '+31 g protein a day.', note_bn: 'দিনে +৩১ গ্রাম প্রোটিন।' },
]

/** Side dishes that turn the protein dish into a whole meal (per standard portion, raw weight). */
export const SIDE_RICE_G = 75
export const SIDE_VEG_G = 100
/** Mixed seasonal vegetables per 100 g (INFS Bangladesh food table averages) and a typical Dhaka price. */
export const VEG = { protein: 2, carbs: 7, fat: 0.2, fibre: 2.5, iron: 0.8, zinc: 0.3, priceKg: 50 }
/** Fruit and milk added when the budget allows: per 100 g of banana and whole milk (USDA), our estimate of Dhaka prices. */
export const FRUIT = { protein: 1.09, carbs: 22.8, fat: 0.33, fibre: 2.6, iron: 0.26, zinc: 0.15, priceKg: 100 }
export const MILK = { protein: 3.15, carbs: 4.78, fat: 3.27, fibre: 0, iron: 0.03, zinc: 0.37, priceKg: 100 }
export const FRUIT_G = 100
export const MILK_G = 200
export const EGG_G = 50

export interface Nutrients {
  grams: number
  protein: number
  kcal: number
  iron: number
  zinc: number
  fibre: number
}

/** Nutrients in one standard (average-person) portion of a recipe. */
export function mealNutrients(score: {
  total_mass_g: number
  total_protein_g: number
  carbs_g: number
  fat_g: number
  iron_mg: number
  zinc_mg: number
  fiber_g: number
}): Nutrients {
  return {
    grams: score.total_mass_g,
    protein: score.total_protein_g,
    kcal: 4 * (score.total_protein_g + score.carbs_g) + 9 * score.fat_g,
    iron: score.iron_mg,
    zinc: score.zinc_mg,
    fibre: score.fiber_g,
  }
}

export const scaleNutrients = (n: Nutrients, f: number): Nutrients => ({
  grams: n.grams * f,
  protein: n.protein * f,
  kcal: n.kcal * f,
  iron: n.iron * f,
  zinc: n.zinc * f,
  fibre: n.fibre * f,
})
