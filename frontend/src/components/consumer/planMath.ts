/** Loads the dishes for a plan from the server's calculator (/api/dishes) and builds the weekly menu from them. */
import { useEffect, useMemo, useRef, useState } from 'react'
import { api } from '../../api'
import type { Ingredient } from '../../types'
import { proteinPerMeal, type Plan } from './household'
import { buildMenu, type Dish, type WeekMenu } from './weekMenu'

export const dishName = (r: { name_en: string; name_bn: string }, lang: 'bn' | 'en') => (lang === 'bn' ? r.name_bn : r.name_en)

export interface MenuState {
  dishes: Dish[] | null
  menu: WeekMenu | null
  foods: Record<string, Ingredient | undefined>
  busy: boolean
  error: boolean
}

/** The menu for a plan; recalculated shortly after any change, and the same everywhere it is shown. */
export function useMenu(plan: Plan, ingredients: Ingredient[], baselines: Ingredient[]): MenuState {
  const [dishes, setDishes] = useState<Dish[] | null>(null)
  const [busy, setBusy] = useState(true)
  const [error, setError] = useState(false)
  const latest = useRef(0)
  const protein = proteinPerMeal(plan)
  // Only these answers change the dishes; budget, days and swaps only change which are chosen.
  const request = JSON.stringify({
    protein_g: protein,
    price_tier: plan.priceTier,
    excluded_allergens: plan.avoidAllergens,
    exclude_ids: [...plan.excludeIds, ...(plan.condition === 'diabetes' ? ['white_rice'] : [])],
    price_overrides: plan.myPrices,
  })
  useEffect(() => {
    const id = ++latest.current
    setBusy(true)
    const timer = setTimeout(async () => {
      try {
        const r = await api.dishes(JSON.parse(request))
        if (id !== latest.current) return
        setDishes(r.dishes)
        setError(false)
      } catch {
        if (id === latest.current) setError(true)
      } finally {
        if (id === latest.current) setBusy(false)
      }
    }, 250)
    return () => clearTimeout(timer)
  }, [request])

  const foods = useMemo(() => Object.fromEntries([...ingredients, ...baselines].map((i) => [i.id, i])), [ingredients, baselines])
  const menu = useMemo(() => (dishes && ingredients.length ? buildMenu(plan, dishes, foods) : null), [plan, dishes, foods, ingredients.length])
  return { dishes, menu, foods, busy, error }
}
