/** Pieces of the weekly menu shared by the planner, the advice page and the nutritionist's desk. */
import { RotateCcw } from 'lucide-react'
import { num, taka } from '../../fmt'
import { FOOD_INFO, foodName } from '../../foods'
import type { Lang } from '../../types'
import { FieldLabel, NumberBadge, btn, cx } from '../ui'
import { EGG_G, type Plan } from './household'
import { dishName } from './planMath'
import { animalCounts, slotKey, wanted, type Animal, type Dish, type WeekMenu } from './weekMenu'

const KIND_EMOJI: Record<Dish['kind'], string> = { fish: '🐟', egg: '🥚', chicken: '🍗', plant: '🍲' }

export function mealLabel(meal: number, mealsPerDay: number, lang: Lang) {
  const names = [
    ['Breakfast', 'সকাল'],
    ['Lunch', 'দুপুর'],
    ['Dinner', 'রাত'],
  ]
  const n = names[mealsPerDay === 3 ? meal : meal + 1] ?? names[2]
  return n[lang === 'bn' ? 1 : 0]
}

/** "2 eggs", "350 g", "1.25 kg", "1.4 litres". */
export function quantity(id: string, grams: number, lang: Lang) {
  const tr = (en: string, bn: string) => (lang === 'bn' ? bn : en)
  if (id === 'egg_farm') {
    const count = Math.ceil(grams / EGG_G - 0.01)
    const eggs = num(count, lang)
    return tr(`${eggs} ${count === 1 ? 'egg' : 'eggs'}`, `${eggs}টি`)
  }
  const [big, small] = id === 'milk' ? [tr('litres', 'লিটার'), tr('ml', 'মি.লি.')] : [tr('kg', 'কেজি'), tr('g', 'গ্রাম')]
  return grams >= 1000 ? `${num(grams / 1000, lang, 2)} ${big}` : `${num(grams, lang)} ${small}`
}

/** "Red lentils 80 g", "2 eggs". */
export const foodAmount = (id: string, grams: number, lang: Lang) =>
  id === 'egg_farm' && lang === 'en' ? quantity(id, grams, lang) : `${foodName(id, lang, id)} ${quantity(id, grams, lang)}`

/** Fish, egg and chicken: as many meals a week as the budget allows, or an exact number up to every meal. */
export function AnimalPicker({ lang, plan, onChange }: { lang: Lang; plan: Plan; onChange: (p: Partial<Plan>) => void }) {
  const tr = (en: string, bn: string) => (lang === 'bn' ? bn : en)
  const n0 = (v: number) => num(v, lang)
  const slots = 7 * plan.mealsPerDay
  const rows: Array<[Animal, 'fishMeals' | 'eggMeals' | 'chickenMeals', string, boolean]> = [
    ['fish', 'fishMeals', tr('Fish', 'মাছ'), plan.avoidAllergens.includes('fish') || plan.excludeIds.includes('fish_pangas_rohu')],
    ['egg', 'eggMeals', tr('Egg', 'ডিম'), plan.avoidAllergens.includes('egg') || plan.excludeIds.includes('egg_farm')],
    ['chicken', 'chickenMeals', tr('Chicken', 'মুরগি'), plan.excludeIds.includes('chicken_broiler')],
  ]
  const label = (n: number) => {
    const daily = n % 7 === 0 ? tr(` (${n / 7} a day)`, ` (রোজ ${n0(n / 7)} বেলা)`) : ''
    return tr(`${n} ${n === 1 ? 'meal' : 'meals'} a week${daily}`, `সপ্তাহে ${n0(n)} বেলা${daily}`)
  }
  return (
    <div>
      <FieldLabel>{tr('Fish, egg and chicken', 'মাছ, ডিম ও মুরগি')}</FieldLabel>
      <div className="space-y-2">
        {rows.map(([kind, field, name, avoided]) => {
          const value = wanted(plan, kind)
          const others = rows.reduce((s, [k]) => s + (k === kind ? 0 : wanted(plan, k) ?? 0), 0)
          const max = Math.max(value ?? 0, slots - others)
          return (
            <label key={kind} className="flex items-center gap-3">
              <span className="w-20 shrink-0 text-sm text-ink">
                {KIND_EMOJI[kind]} {name}
              </span>
              <select
                disabled={avoided}
                value={avoided ? '0' : value === null ? 'auto' : String(value)}
                onChange={(e) => onChange({ [field]: e.target.value === 'auto' ? null : Number(e.target.value) })}
                className="h-11 min-w-0 flex-1 rounded-xl border border-line-strong bg-canvas px-2 text-sm text-ink disabled:opacity-60"
              >
                <option value="auto">{tr('As the budget allows', 'বাজেটে যতটা হয়')}</option>
                <option value="0">{avoided ? tr('Left out', 'বাদ দেওয়া হয়েছে') : tr('None', 'লাগবে না')}</option>
                {Array.from({ length: max }, (_, i) => (
                  <option key={i} value={i + 1}>
                    {label(i + 1)}
                  </option>
                ))}
              </select>
            </label>
          )
        })}
      </div>
    </div>
  )
}

/** Every meal of the week. With onSwap, each meal can be changed to another dish. */
export function WeekGrid({
  lang,
  week,
  dishes,
  swaps = {},
  onSwap,
}: {
  lang: Lang
  week: Array<Array<{ id: string; name_en: string; name_bn: string; kind: Dish['kind'] }>>
  dishes?: Dish[]
  swaps?: Record<string, string>
  onSwap?: (swaps: Record<string, string>) => void
}) {
  const tr = (en: string, bn: string) => (lang === 'bn' ? bn : en)
  const swapped = Object.keys(swaps).length > 0
  return (
    <>
      <ol className="grid gap-2 sm:grid-cols-2 xl:grid-cols-4">
        {week.map((day, d) => (
          <li key={d} className="break-inside-avoid rounded-xl border border-line bg-canvas p-3">
            <div className="mb-1.5 text-xs font-semibold text-ink-3">{tr(`Day ${d + 1}`, `দিন ${num(d + 1, lang)}`)}</div>
            <ul className="space-y-2">
              {day.map((dish, m) => {
                const key = slotKey(d, m)
                const meal = mealLabel(m, day.length, lang)
                return (
                  <li key={m}>
                    <div className="text-[11px] text-ink-3">{meal}</div>
                    {onSwap && dishes ? (
                      <select
                        aria-label={tr(`Day ${d + 1}, ${meal}: change dish`, `দিন ${num(d + 1, lang)}, ${meal}: পদ বদলান`)}
                        value={dish.id}
                        onChange={(e) => onSwap({ ...swaps, [key]: e.target.value })}
                        className={cx(
                          'h-10 w-full min-w-0 rounded-lg border bg-surface px-1.5 text-sm font-medium text-ink',
                          swaps[key] ? 'border-brand' : 'border-line-strong'
                        )}
                      >
                        {dishes.map((x) => (
                          <option key={x.id} value={x.id}>
                            {KIND_EMOJI[x.kind]} {dishName(x, lang)}
                          </option>
                        ))}
                      </select>
                    ) : (
                      <div className="text-sm font-medium text-ink">
                        {KIND_EMOJI[dish.kind]} {dishName(dish, lang)}
                      </div>
                    )}
                  </li>
                )
              })}
            </ul>
          </li>
        ))}
      </ol>
      {onSwap && (
        <p className="no-print mt-3 text-xs text-ink-3">
          {tr('Tap a dish to change it. The shopping list and cost follow.', 'কোনো পদে চাপ দিয়ে বদলে নিন। বাজারের তালিকা ও খরচ সাথে সাথে বদলাবে।')}{' '}
          {swapped && (
            <button type="button" className={cx(btn.link, 'inline-flex items-center gap-1')} onClick={() => onSwap({})}>
              <RotateCcw className="h-3 w-3" />
              {tr('Undo my changes', 'আমার বদলগুলো বাতিল')}
            </button>
          )}
        </p>
      )}
    </>
  )
}

/** "Fish 4 meals · egg 4 meals · fruit and milk every day": what the money buys. */
export function menuHighlights(menu: WeekMenu, lang: Lang): string[] {
  const c = animalCounts(menu)
  const tr = (en: string, bn: string) => (lang === 'bn' ? bn : en)
  const out = (
    [
      ['fish', 'Fish', 'মাছ'],
      ['egg', 'Egg', 'ডিম'],
      ['chicken', 'Chicken', 'মুরগি'],
    ] as const
  )
    .filter(([k]) => c[k] > 0)
    .map(([k, en, bn]) => tr(`${en}: ${c[k]} ${c[k] === 1 ? 'meal' : 'meals'}`, `${bn} ${num(c[k], lang)} বেলা`))
  const plant = menu.week.flat().length - c.fish - c.egg - c.chicken
  if (plant) out.push(tr(`Dal or soya: ${plant} ${plant === 1 ? 'meal' : 'meals'}`, `ডাল বা সয়ার পদ ${num(plant, lang)} বেলা`))
  if (menu.extras.fruit) out.push(tr('Fruit every day', 'রোজ ফল'))
  if (menu.extras.milk) out.push(tr('Milk every day', 'রোজ দুধ'))
  if (menu.extras.veg) out.push(tr('Extra vegetables', 'বাড়তি সবজি'))
  if (menu.extras.peanut) out.push(tr('Peanuts every day', 'রোজ চিনাবাদাম'))
  for (const id of Object.keys(menu.extras))
    if (!['fruit', 'milk', 'veg', 'peanut'].includes(id)) out.push(tr(`${foodName(id, 'en', id)} every day`, `রোজ ${foodName(id, 'bn', id)}`))
  return out
}

/** Cooking steps for a dish, from the foods in it. */
export function CookSteps({ lang, foods }: { lang: Lang; foods: string[] }) {
  const tr = (en: string, bn: string) => (lang === 'bn' ? bn : en)
  const steps = foods.map((id) => FOOD_INFO[id]).filter((f) => f?.prep_en).map((f) => tr(f!.prep_en!, f!.prep_bn!))
  const curry = foods.find((id) => ['egg_farm', 'fish_pangas_rohu', 'chicken_broiler'].includes(id))
  steps.push(
    curry
      ? tr(
          `Fry onion, garlic, turmeric and chilli in a little oil, add water and salt, then simmer the ${foodName(curry, 'en', '').toLowerCase()} in it until done. Boil the dal separately and serve both with rice.`,
          `অল্প তেলে পেঁয়াজ, রসুন, হলুদ ও মরিচ কষিয়ে পানি ও লবণ দিন, তাতে ${foodName(curry, 'bn', '')} দিয়ে সেদ্ধ হওয়া পর্যন্ত রাঁধুন। ডাল আলাদা রান্না করে ভাতের সাথে পরিবেশন করুন।`
        )
      : foods.includes('wheat_atta')
        ? tr(
            'Fry onion, garlic and spices in a little oil, add everything except the ruti, salt, and simmer until soft. Add any vegetables you have.',
            'অল্প তেলে পেঁয়াজ, রসুন ও মসলা ভেজে রুটি বাদে সব উপকরণ ও লবণ দিন, নরম হওয়া পর্যন্ত রান্না করুন। হাতে থাকা সবজিও দিন।'
          )
        : tr(
            'Fry onion, garlic and spices in a little oil, add everything with salt and water, and simmer until soft. Add any vegetables you have.',
            'অল্প তেলে পেঁয়াজ, রসুন ও মসলা ভেজে সব উপকরণ, লবণ ও পানি দিন, নরম হওয়া পর্যন্ত রান্না করুন। হাতে থাকা সবজিও দিন।'
          )
  )
  return (
    <ol className="mt-2 space-y-2">
      {steps.map((s, i) => (
        <li key={i} className="flex gap-3">
          <NumberBadge n={i + 1} lang={lang} tone="soft" />
          <span className="text-sm leading-6 text-ink-2">{s}</span>
        </li>
      ))}
    </ol>
  )
}

/** Price as people see it in the shop: eggs by the piece, everything else per kg. */
export const shopPrice = (id: string, perKg: number, lang: Lang) =>
  id === 'egg_farm'
    ? `${taka((perKg * EGG_G) / 1000, lang, 1)}/${lang === 'bn' ? 'টি' : 'egg'}`
    : `${taka(perKg, lang)}/${id === 'milk' ? (lang === 'bn' ? 'লিটার' : 'litre') : lang === 'bn' ? 'কেজি' : 'kg'}`
