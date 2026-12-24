import { CookingPot, HeartPulse, ShoppingBasket } from 'lucide-react'
import { num, roundToTotal, taka } from '../../fmt'
import { FOOD_INFO, foodName } from '../../foods'
import type { Lang } from '../../types'
import { Card, CardHeader, Meter } from '../ui'
import { CONDITIONS } from '../consumer/household'
import { CookSteps, WeekGrid, foodAmount, quantity } from '../consumer/MenuParts'
import type { Chart } from './chart'

/** An approved chart as the client sees it: the week, the shopping, what it gives, and how to cook it. */
export function ChartView({ lang, chart }: { lang: Lang; chart: Chart }) {
  const tr = (en: string, bn: string) => (lang === 'bn' ? bn : en)
  const n0 = (v: number, d = 0) => num(v, lang, d)
  const people = chart.people.length
  const costs = roundToTotal(chart.rows.map((r) => r.cost))
  const condition = CONDITIONS.find((c) => c.id === chart.condition)
  const week = chart.week.map((day) => day.map((id) => ({ id, ...chart.dishes[id] })))
  const pct = (k: 'protein' | 'kcal' | 'iron' | 'zinc' | 'fibre') => (chart.gives[k] / chart.needs[k]) * 100
  return (
    <div className="space-y-6">
      <Card>
        <CardHeader
          title={tr('The menu', 'খাবারের তালিকা')}
          subtitle={
            tr(`${people === 1 ? '1 person' : `${people} people`} · ${chart.days} days`, `${n0(people)} জন · ${n0(chart.days)} দিন`) +
            (chart.days > 7 ? tr(' · repeat this week', ' · এই সপ্তাহটি বারবার চলবে') : '') +
            (condition && condition.id !== 'none' ? ` · ${tr(condition.en, condition.bn)}` : '')
          }
        />
        <WeekGrid lang={lang} week={week} />
        {chart.daily.length > 0 && (
          <p className="mt-3 text-sm text-ink-2">
            {tr('Also every day, per person: ', 'সাথে রোজ, জনপ্রতি: ')}
            {chart.daily.map(([id, g]) => foodAmount(id, g, lang)).join(', ')}
          </p>
        )}
      </Card>
      <Card>
        <CardHeader icon={HeartPulse} title={tr('What it gives in a day', 'দিনে যা পাবেন')} subtitle={tr('An average portion, as a share of the daily need', 'গড় পরিমাণে, দৈনিক চাহিদার কত ভাগ')} />
        <div className="grid gap-x-8 gap-y-3 sm:grid-cols-2">
          {(
            [
              ['protein', tr('Protein', 'প্রোটিন'), tr('g', 'গ্রাম'), 55],
              ['kcal', tr('Energy', 'শক্তি'), 'kcal', 0],
              ['iron', tr('Iron', 'আয়রন'), 'mg', 40],
              ['zinc', tr('Zinc', 'জিংক'), 'mg', 40],
              ['fibre', tr('Fibre', 'আঁশ'), tr('g', 'গ্রাম'), 40],
            ] as const
          ).map(([k, label, unit, good]) => (
            <Meter
              key={k}
              label={label}
              value={
                k === 'protein' && chart.condition === 'kidney' && people === 1
                  ? tr(`${n0(chart.gives[k])} of a ${n0(chart.needs[k])} ${unit} limit`, `সীমা ${n0(chart.needs[k])} ${unit}, এতে ${n0(chart.gives[k])}`)
                  : `${n0(chart.gives[k])} / ${n0(chart.needs[k])} ${unit} · ${n0(pct(k))}%`
              }
              pct={pct(k)}
              good={k === 'protein' && chart.condition === 'kidney' ? 0 : good}
            />
          ))}
        </div>
      </Card>
      <Card>
        <CardHeader icon={ShoppingBasket} title={tr('What to buy', 'যা কিনবেন')} subtitle={tr(`For all ${chart.days} days, at the prices on the day it was approved`, `পুরো ${n0(chart.days)} দিনের জন্য, অনুমোদনের দিনের দামে`)} />
        <ul className="divide-y divide-line text-sm">
          {chart.rows.map((r, i) => (
            <li key={r.id} className="flex items-center gap-3 py-2">
              <span aria-hidden>{FOOD_INFO[r.id]?.emoji}</span>
              <span className="flex-1 text-ink">{foodName(r.id, lang, r.id)}</span>
              <span className="font-semibold text-ink tabular-nums">{quantity(r.id, r.grams, lang)}</span>
              <span className="w-16 text-right text-ink-2 tabular-nums">{taka(costs[i], lang)}</span>
            </li>
          ))}
          <li className="flex justify-between py-2 font-semibold text-ink">
            <span>{tr('Total', 'মোট')}</span>
            <span className="text-brand tabular-nums">{taka(chart.cost, lang)}</span>
          </li>
        </ul>
        <p className="mt-2 text-xs text-ink-3">{tr('Oil, onion, salt and spices are not counted here.', 'তেল, পেঁয়াজ, লবণ ও মসলা এই হিসাবে ধরা নেই।')}</p>
      </Card>
      <Card>
        <CardHeader
          icon={CookingPot}
          title={tr('Recipes', 'রেসিপি')}
          subtitle={people > 1 ? tr(`Uncooked amounts for all ${people} people, one meal`, `${n0(people)} জনের এক বেলার কাঁচা পরিমাণ`) : tr('Uncooked amounts for one meal', 'এক বেলার কাঁচা পরিমাণ')}
        />
        <div className="space-y-6">
          {Object.entries(chart.dishes).map(([id, d]) => (
            <div key={id} className="break-inside-avoid">
              <h4 className="font-semibold text-ink">{tr(d.name_en, d.name_bn)}</h4>
              <p className="mt-0.5 text-sm text-ink-2">{d.items.map(([f, g]) => foodAmount(f, g * people, lang)).join(' · ')}</p>
              <CookSteps lang={lang} foods={d.items.map(([f]) => f)} />
            </div>
          ))}
        </div>
      </Card>
    </div>
  )
}
