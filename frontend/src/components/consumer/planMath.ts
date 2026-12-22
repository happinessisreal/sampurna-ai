/**
 * Recipe search, day-by-day schedule and cost maths shared by the weekly planner,
 * the Protein Advisor's result screen and the nutritionist's client planner.
 * Every figure comes from the server's deterministic calculator (/api/dishes).
 */
import { api } from '../../api'
import type { Ingredient, OptimizeResponse } from '../../types'
import { EGG_G, FISH_G, SIDE_RICE_G, SIDE_VEG_G, VEG, effectiveMembers, type Plan } from './household'

export type Score = NonNullable<OptimizeResponse['score']>
export interface Recipe {
  /** Dish id and names, e.g. "khichuri" / "Dal khichuri". */
  id: string
  name_en: string
  name_bn: string
  score: Score
  /** Chicken giving the same protein: cost (৳) and CO₂e (g). */
  chicken?: { cost: number; co2: number }
}

export const dishName = (r: Recipe, lang: 'bn' | 'en') => (lang === 'bn' ? r.name_bn : r.name_en)

/** Up to three affordable everyday dishes, each a complete protein built on a different main food. */
export async function fetchRecipes(plan: Plan, protein: number): Promise<Recipe[]> {
  const r = await api.dishes({
    protein_g: protein,
    price_tier: plan.priceTier,
    excluded_allergens: plan.avoidAllergens,
    exclude_ids: [...plan.excludeIds, ...(plan.condition === 'diabetes' ? ['white_rice'] : [])],
    price_overrides: plan.myPrices,
  })
  return r.dishes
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
