/**
 * Photo -> nutrition report -> what to buy. The AI only names the foods; the person can correct the list,
 * and every figure comes from the tracker's food table and FAO/WHO needs.
 */
import { useMemo, useState } from 'react'
import { Check, Info, Plus, ShoppingBasket, X } from 'lucide-react'
import type { ScanResult } from '../../api'
import { num } from '../../fmt'
import type { Lang, Section } from '../../types'
import { Badge, Card, CardHeader, Chip, Meter, btn, cx } from '../ui'
import { CONSUMER_KEY, loadPlan } from '../consumer/household'
import type { Avoid, NutrientId } from '../track/foods'
import { ITEMS, LOW, dailyNeeds, gaps, itemById, suggestFoods, sumEntries, type Profile } from '../track/nutrition'
import { NUTRIENTS, trackedPeople } from '../track/NutritionTracker'
import { TYPICAL, countOnce, foodsIn } from './report'

const SHOWN: NutrientId[] = ['kcal', 'protein', 'iron', 'calcium', 'vita', 'vitc', 'folate', 'zinc', 'fibre']
/** Tracker food -> the food on the weekly shopping list. */
const MARKET: Record<string, string> = {
  rice: 'white_rice', ruti: 'wheat_atta', lentils: 'red_lentil', mung: 'mung_bean', mashkalai: 'black_gram', chickpeas: 'chickpea',
  soybean: 'soybean_dry', soya_chunks: 'soy_tvp', peanut: 'peanut', egg: 'egg_farm', rui: 'fish_pangas_rohu', pangas: 'fish_pangas_rohu',
  chicken: 'chicken_broiler', milk: 'milk',
}

export function PhotoReport({ lang, scan, onNavigate }: { lang: Lang; scan: ScanResult; onNavigate: (s: Section) => void }) {
  const tr = (en: string, bn: string) => (lang === 'bn' ? bn : en)
  const n0 = (v: number) => num(v, lang)
  const unknown = scan.items.filter((i) => !i.id)
  const [ids, setIds] = useState<string[]>(() => foodsIn(scan))
  const [buy, setBuy] = useState<string[]>([])
  const [saved, setSaved] = useState<'home' | 'buy' | null>(null)
  const [people] = useState(trackedPeople)
  const [who, setWho] = useState(0)
  const [plan] = useState(() => loadPlan(CONSUMER_KEY))

  const person: Profile = people[who] ?? TYPICAL
  const avoid = useMemo(() => {
    const fromPlan = plan.avoidAllergens.filter((a): a is Avoid => ['soy', 'peanut', 'milk', 'egg', 'fish'].includes(a))
    return [...new Set([...person.avoid, ...fromPlan])]
  }, [person, plan])
  const needs = dailyNeeds(person)
  const menu = scan.kind === 'menu'
  const totals = sumEntries(ids.map((id) => ({ id, n: 1 })))
  const low = person.health === 'kidney' ? [] : gaps(totals, needs).slice(0, 4)
  const picked = ids.map((id) => itemById.get(id)!)
  const unsafe = picked.filter((i) => i.avoid.some((a) => avoid.includes(a)))

  /** A menu is a choice, not a meal: rank its dishes by how evenly they fill the day's needs. */
  const ranked = [...picked]
    .filter((i) => !unsafe.includes(i))
    .map((item) => {
      const pct = (k: NutrientId) => (needs[k] ? Math.min(1, item.serving[k] / needs[k]!) : 0)
      const keys: NutrientId[] = ['protein', 'iron', 'fibre', 'folate', 'calcium', 'vita', 'vitc', 'zinc']
      return { item, score: keys.reduce((s, k) => s + pct(k), 0) / keys.length, best: [...keys].sort((a, b) => pct(b) - pct(a)).slice(0, 2) }
    })
    .sort((a, b) => b.score - a.score)

  const savePlan = (patch: Partial<typeof plan>, what: 'home' | 'buy') => {
    try {
      localStorage.setItem(CONSUMER_KEY, JSON.stringify({ ...loadPlan(CONSUMER_KEY), ...patch }))
      setSaved(what)
    } catch {
      /* storage unavailable */
    }
  }
  const atHome = [...new Set(ids.map((id) => MARKET[id]).filter(Boolean))]

  if (scan.kind === 'medical')
    return (
      <Card tone="warn">
        <p className="text-sm text-warn-ink">
          {tr('This looks like a medical report or medicine. Please show it to a doctor or nutritionist: this app does not read medical papers.', 'এটি চিকিৎসার রিপোর্ট বা ওষুধের ছবি মনে হচ্ছে। চিকিৎসক বা পুষ্টিবিদকে দেখান: এই অ্যাপ চিকিৎসার কাগজ পড়ে না।')}
        </p>
      </Card>
    )

  return (
    <div className="space-y-5">
      <Card>
        <CardHeader
          title={tr('1. Foods in your photo', '১. ছবিতে যা আছে')}
          subtitle={tr('Named by AI. Remove what is wrong and add what is missing.', 'AI চিনেছে। ভুল হলে বাদ দিন, বাদ পড়লে যোগ করুন।')}
        />
        {!ids.length && (
          <p className="mb-3 text-sm text-ink-2">{tr('No food we know was found. Add the foods yourself below.', 'চেনা কোনো খাবার পাওয়া যায়নি। নিচ থেকে নিজে যোগ করুন।')}</p>
        )}
        <div className="flex flex-wrap items-center gap-2">
          {picked.map((i) => (
            <Chip key={i.id} active onClick={() => setIds(ids.filter((x) => x !== i.id))} title={tr('Remove', 'বাদ দিন')}>
              {i.emoji} {tr(i.en, i.bn)}
              <X className="h-3 w-3" />
            </Chip>
          ))}
          <select
            aria-label={tr('Add a food', 'খাবার যোগ করুন')}
            value=""
            onChange={(e) => {
              const id = e.target.value
              // Adding a whole dish replaces the rice and dal already listed. A single food is added as asked.
              const isDish = itemById.get(id)?.group === 'meal'
              setIds(isDish && !menu ? countOnce([id, ...ids]) : [...ids, id])
            }}
            className="h-9 rounded-full border border-line-strong bg-surface px-3 text-xs text-ink-2"
          >
            <option value="">{tr('+ Add a food', '+ খাবার যোগ করুন')}</option>
            {ITEMS.filter((i) => !ids.includes(i.id)).map((i) => (
              <option key={i.id} value={i.id}>
                {tr(i.en, i.bn)}
              </option>
            ))}
          </select>
        </div>
        {unknown.length > 0 && (
          <p className="mt-3 text-xs text-ink-3">
            {tr('Also seen, but not in our food table, so not counted: ', 'আরও দেখা গেছে, তবে আমাদের তালিকায় নেই বলে হিসাবে ধরা হয়নি: ')}
            {unknown.map((i) => tr(i.name_en, i.name_bn)).join(', ')}
          </p>
        )}
        {unsafe.length > 0 && (
          <p className="mt-3 rounded-xl bg-danger-soft px-4 py-2.5 text-sm text-danger-ink">
            {tr('You said you avoid these: ', 'আপনি এগুলো এড়িয়ে চলেন: ')}
            {unsafe.map((i) => tr(i.en, i.bn)).join(', ')}
          </p>
        )}
      </Card>

      {ids.length > 0 && (
        <Card>
          <CardHeader
            title={menu ? tr('2. Best choices on this menu', '২. এই মেনুর সেরা পছন্দ') : tr('2. What it gives you', '২. এতে কী পাবেন')}
            subtitle={
              menu
                ? tr('By how much of your daily need one serving fills.', 'এক পরিবেশনে দৈনিক চাহিদার কতটা পূরণ হয়, সেই হিসাবে।')
                : tr('One serving of each food, as a share of your daily need.', 'প্রতিটি খাবারের এক পরিবেশন, আপনার দৈনিক চাহিদার কত ভাগ।')
            }
            right={
              people.length > 1 ? (
                <select value={who} onChange={(e) => setWho(Number(e.target.value))} aria-label={tr('For whom', 'কার জন্য')} className="h-9 rounded-lg border border-line-strong bg-canvas px-2 text-xs text-ink">
                  {people.map((p, i) => (
                    <option key={i} value={i}>
                      {p.name || tr(`Person ${i + 1}`, `ব্যক্তি ${n0(i + 1)}`)}
                    </option>
                  ))}
                </select>
              ) : undefined
            }
          />
          {people.length === 0 && (
            <p className="mb-4 flex items-start gap-2 text-xs text-ink-3">
              <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              <span>
                {tr('Shown for a typical 30-year-old woman. ', 'এটি ৩০ বছরের একজন সাধারণ নারীর হিসাব। ')}
                <button type="button" className={btn.link} onClick={() => onNavigate('track')}>
                  {tr('Enter your age and weight for your own figures', 'নিজের হিসাব পেতে বয়স ও ওজন দিন')}
                </button>
              </span>
            </p>
          )}
          {person.health === 'kidney' ? (
            <p className="text-sm text-ink-2">{tr('With kidney disease your doctor sets the limits, so no targets are shown here.', 'কিডনি রোগে সীমা ঠিক করেন চিকিৎসক, তাই এখানে কোনো লক্ষ্য দেখানো হচ্ছে না।')}</p>
          ) : menu ? (
            <ol className="space-y-2">
              {ranked.slice(0, 4).map(({ item, best }, i) => (
                <li key={item.id} className={cx('flex items-center gap-3 rounded-xl border p-3', i === 0 ? 'border-brand bg-brand-soft' : 'border-line bg-canvas')}>
                  <span className="text-xl" aria-hidden>{item.emoji}</span>
                  <span className="flex-1 text-sm font-medium text-ink">{tr(item.en, item.bn)}</span>
                  <span className="text-xs text-ink-2">
                    {best.map((k) => `${tr(NUTRIENTS[k].en, NUTRIENTS[k].bn)} ${n0((item.serving[k] / (needs[k] ?? Infinity)) * 100)}%`).join(' · ')}
                  </span>
                </li>
              ))}
            </ol>
          ) : (
            <div className="grid gap-x-8 gap-y-3 sm:grid-cols-2">
              {SHOWN.filter((k) => needs[k]).map((k) => {
                const pct = (totals[k] / needs[k]!) * 100
                return (
                  <Meter
                    key={k}
                    label={tr(NUTRIENTS[k].en, NUTRIENTS[k].bn)}
                    value={`${num(totals[k], lang, totals[k] < 10 ? 1 : 0)} ${tr(NUTRIENTS[k].unit_en, NUTRIENTS[k].unit_bn)} · ${n0(pct)}%`}
                    pct={pct}
                    good={k === 'kcal' ? 0 : LOW * 100}
                  />
                )
              })}
            </div>
          )}
        </Card>
      )}

      {ids.length > 0 && !menu && low.length > 0 && (
        <Card>
          <CardHeader
            icon={ShoppingBasket}
            title={tr('3. What to buy to complete it', '৩. পূরণ করতে যা কিনবেন')}
            subtitle={tr('Everyday local foods that fill the biggest gaps.', 'সবচেয়ে বড় ঘাটতিগুলো মেটায়, এমন সহজলভ্য দেশি খাবার।')}
          />
          <ul className="space-y-3">
            {low.map((k) => (
              <li key={k}>
                <div className="mb-1.5 text-sm text-ink-2">
                  {tr(`${NUTRIENTS[k].en} is low`, `${NUTRIENTS[k].bn} কম`)}{' '}
                  <Badge tone="warn" size="sm">
                    {n0((totals[k] / needs[k]!) * 100)}%
                  </Badge>
                </div>
                <div className="flex flex-wrap gap-2">
                  {suggestFoods(k, needs, avoid)
                    .filter(({ item }) => !ids.includes(item.id))
                    .map(({ item, pct }) => {
                      const on = buy.includes(item.id)
                      return (
                        <Chip key={item.id} active={on} onClick={() => setBuy(on ? buy.filter((x) => x !== item.id) : [...buy, item.id])}>
                          {on ? <Check className="h-3 w-3" /> : <Plus className="h-3 w-3" />}
                          {item.emoji} {tr(item.en, item.bn)} +{n0(pct)}%
                        </Chip>
                      )
                    })}
                </div>
              </li>
            ))}
          </ul>
          <div className="mt-5 flex flex-wrap gap-2 border-t border-line pt-4">
            <button
              type="button"
              className={btn.primary}
              disabled={!buy.length}
              onClick={() => savePlan({ fromPhoto: [...new Set([...loadPlan(CONSUMER_KEY).fromPhoto, ...buy])] }, 'buy')}
            >
              <ShoppingBasket className="h-4 w-4" />
              {tr('Add to my shopping list', 'বাজারের তালিকায় যোগ করুন')}
            </button>
            {scan.kind === 'ingredients' && atHome.length > 0 && (
              <button type="button" className={btn.secondary} onClick={() => savePlan({ pantry: [...new Set([...loadPlan(CONSUMER_KEY).pantry, ...atHome])] }, 'home')}>
                {tr('I have these at home', 'ছবির খাবারগুলো ঘরে আছে')}
              </button>
            )}
          </div>
          {saved && (
            <p className="mt-3 text-sm text-brand" role="status">
              {saved === 'buy' ? tr('Added.', 'যোগ হয়েছে।') : tr('Taken off the shopping list.', 'বাজারের তালিকা থেকে বাদ গেছে।')}{' '}
              <button type="button" className={btn.link} onClick={() => onNavigate('shopping')}>
                {tr('Open shopping list', 'বাজারের তালিকা খুলুন')}
              </button>
            </p>
          )}
        </Card>
      )}
      <p className="text-center text-xs text-ink-3">{tr('Estimates for ordinary servings, not medical advice.', 'সাধারণ পরিবেশনের আনুমানিক হিসাব, চিকিৎসা পরামর্শ নয়।')}</p>
    </div>
  )
}
