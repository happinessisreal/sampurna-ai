/**
 * Recipe search, day-by-day schedule and cost maths shared by the weekly planner,
 * the Protein Advisor's result screen and the nutritionist's client planner.
 * Every figure comes from the server's deterministic calculator (/api/optimize).
 */
import { api } from '../../api'
import type { Ingredient, OptimizeRequest, OptimizeResponse } from '../../types'
import { EGG_G, FISH_G, SIDE_RICE_G, SIDE_VEG_G, VEG, effectiveMembers, type Plan } from './household'

export type Score = NonNullable<OptimizeResponse['score']>
export interface Recipe {
  score: Score
  ids: string[]
  /** Chicken giving the same protein: cost (৳) and CO₂e (g). */
  chicken?: { cost: number; co2: number }
}

export function buildReq(plan: Plan, protein: number, exclude: string[]): OptimizeRequest {
  return {
    mode: 'cheapest',
    standard: 'fao_2013_diaas',
    price_tier: plan.priceTier,
    min_score: 1.0,
    max_budget_bdt: null,
    max_mass_g: 250,
    protein_target_g: protein,
    cost_weight: 0.55,
    excluded_allergens: plan.avoidAllergens,
    include_ids: [],
    exclude_ids: [...plan.excludeIds, ...exclude, ...(plan.condition === 'diabetes' ? ['white_rice'] : [])],
    price_overrides: plan.myPrices,
    min_fibrous_share: 0.35,
  }
}

/** Up to three different affordable recipes: each one leaves out the main protein food of the ones before. */
export async function fetchRecipes(plan: Plan, protein: number): Promise<Recipe[]> {
  const out: Recipe[] = []
  const skip: string[] = []
  for (let i = 0; i < 3; i++) {
    const r = await api.optimize(buildReq(plan, protein, skip))
    if (!r.feasible || !r.score) break
    const ids = r.score.items.map((it) => it.id)
    const ck = r.baselines?.find((b) => b.baseline_id === 'chicken_broiler')
    const ratio = r.score.total_protein_g / 20
    if (!out.some((o) => o.ids.join() === ids.join()))
      out.push({ score: r.score, ids, chicken: ck && { cost: ck.cost_bdt * ratio, co2: ck.co2e_g * ratio } })
    const main = [...r.score.items].sort((a, b) => b.protein_g - a.protein_g)[0]
    if (!main) break
    skip.push(main.id)
  }
  return out
}

/**
 * Which recipe to cook on each day. Start with the cheapest every day, then swap
 * days to the other recipes (for variety) while the total stays within budget.
 */
export function schedule(recipes: Recipe[], days: number, servingsPerDay: number, budget: number): number[] {
  const pick = Array.from({ length: days }, () => 0)
  if (recipes.length < 2) return pick
  let total = days * recipes[0].score.cost_bdt * servingsPerDay
  for (let d = 0; d < days; d++) {
    const want = d % recipes.length
    if (want === 0) continue
    const extra = (recipes[want].score.cost_bdt - recipes[0].score.cost_bdt) * servingsPerDay
    if (total + extra <= budget) {
      pick[d] = want
      total += extra
    }
  }
  return pick
}

/** Price per kg the plan uses for a food: the user's own price, else shop or TCB price. */
export function priceFor(plan: Plan, ingById: Record<string, Ingredient | undefined>, id: string): number {
  if (plan.myPrices[id]) return plan.myPrices[id]
  if (id === 'veg') return VEG.priceKg
  const ing = ingById[id]
  if (!ing) return 0
  return plan.priceTier === 'tcb_subsidized' ? ing.price_bdt_per_kg_tcb : ing.price_bdt_per_kg_open
}

/** Grams per day of the foods served alongside the protein dish: rice, vegetables, eggs and fish. */
export function sideFoodsPerDay(plan: Plan): Array<[string, number]> {
  const people = effectiveMembers(plan).length
  const servingsPerDay = people * plan.mealsPerDay
  const riceG = plan.fullMeal ? (plan.condition === 'diabetes' ? SIDE_RICE_G / 2 : SIDE_RICE_G) : 0
  const vegG = plan.fullMeal ? SIDE_VEG_G : 0
  return [
    ['white_rice', riceG * servingsPerDay],
    ['veg', vegG * servingsPerDay],
    ['egg_farm', ((plan.eggsPerWeek * EGG_G) / 7) * people],
    ['fish_pangas_rohu', ((plan.fishPerWeek * FISH_G) / 7) * people],
  ]
}

/** Lowest possible cost of the plan: the cheapest recipe every day, plus the side foods. */
export function cheapestPlanCost(plan: Plan, recipes: Recipe[], ingById: Record<string, Ingredient | undefined>) {
  if (!recipes.length) return null
  const people = effectiveMembers(plan).length
  const servingsPerDay = people * plan.mealsPerDay
  const sidesPerDay = sideFoodsPerDay(plan).reduce((s, [id, g]) => s + (g / 1000) * priceFor(plan, ingById, id), 0)
  const perDay = recipes[0].score.cost_bdt * servingsPerDay + sidesPerDay
  return { perDay, total: perDay * plan.days, perPersonPerDay: people ? perDay / people : 0 }
}
