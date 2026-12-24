import { useEffect, useMemo, useRef, useState } from 'react'
import QRCode from 'qrcode'
import {
  AlertTriangle,
  CalendarDays,
  CheckCircle2,
  ChevronDown,
  CookingPot,
  HeartPulse,
  Printer,
  Share2,
  ShoppingBasket,
  ThumbsDown,
  ThumbsUp,
  Volume2,
  SlidersHorizontal,
  Users,
  Wallet,
  X,
} from 'lucide-react'
import { community, type PriceMeta } from '../../api'
import { num, plural, roundToTotal, taka } from '../../fmt'
import { FOOD_INFO, foodName } from '../../foods'
import { HOUSEHOLD_ALLERGENS } from '../../i18n'
import { Hint } from '../Hint'
import { Badge, Card, CardHeader, Chip, FieldLabel, Meter, NumberInput, Segmented, Skeleton, btn, cx, table } from '../ui'
import type { Ingredient, Lang } from '../../types'
import { ProteinAdvisor } from './ProteinAdvisor'
import { AnimalPicker, CookSteps, WeekGrid, foodAmount, menuHighlights, quantity, shopPrice } from './MenuParts'
import { dishName, useMenu } from './planMath'
import { averageDay, priceFor } from './weekMenu'
import { ItemTable } from './PhotoItems'
import { ReviewCard } from '../nutritionist/ReviewCard'
import {
  CONDITIONS,
  CONSUMER_KEY,
  DAILY_NEEDS,
  KINDS,
  EGG_G,
  OWN_PLAN_KEY,
  PLAN_SHARE,
  conditionFor,
  effectiveMembers,
  householdNeed,
  loadPlan,
  mealNutrients,
  memberLabel,
  memberNeed,
  planSharePct,
  portionFactor,
  proteinPerMeal,
  readPlan,
  scaleNutrients,
  type Nutrients,
  type Plan,
} from './household'

export type PlannerView = 'plan' | 'shopping' | 'all'

const stored = (key: string): string | null => {
  try {
    return localStorage.getItem(key)
  } catch {
    return null
  }
}

export function MealPlanner({
  lang,
  ingredients,
  view,
  storageKey,
  institution = false,
  onNavigate,
  baselines = [],
  aboveNav = false,
}: {
  lang: Lang
  ingredients: Ingredient[]
  view: PlannerView
  storageKey: string
  /** Canteen / school scale: head-counts per group, purchase order, impact. */
  institution?: boolean
  onNavigate?: (view: 'plan' | 'shopping' | 'review') => void
  /** Animal foods (eggs, fish, chicken). */
  baselines?: Ingredient[]
  /** The page has a phone bottom navigation bar: keep the running total above it. */
  aboveNav?: boolean
}) {
  const [plan, setPlan] = useState<Plan>(() => {
    const p = loadPlan(storageKey)
    return institution && !p.counts ? { ...p, counts: { adult: 300 }, days: 26, mealsPerDay: 1, budget: 200000 } : p
  })
  const [meta, setMeta] = useState<PriceMeta | null>(null)
  const [crowd, setCrowd] = useState<Record<string, { median: number; reports: number }>>({})
  const [share, setShare] = useState<{ url: string; qr: string } | null>(null)
  const [shareError, setShareError] = useState(false)
  const [openRow, setOpenRow] = useState<string | null>(null)
  const initial = useRef(plan)
  const hadPlan = useRef(storageKey === CONSUMER_KEY && stored(CONSUMER_KEY) !== null)
  const [ownPlan, setOwnPlan] = useState<string | null>(() => (storageKey === CONSUMER_KEY ? stored(OWN_PLAN_KEY) : null))
  const closeShared = (restore: boolean) => {
    if (restore && ownPlan) setPlan(readPlan(JSON.parse(ownPlan)))
    localStorage.removeItem(OWN_PLAN_KEY)
    setOwnPlan(null)
  }

  const tr = (en: string, bn: string) => (lang === 'bn' ? bn : en)
  const n0 = (v: number, d = 0) => num(v, lang, d)
  const tk = (v: number, d = 0) => taka(v, lang, d)
  const update = (patch: Partial<Plan>) => setPlan((p) => ({ ...p, ...patch }))

  useEffect(() => {
    community.priceMeta().then(setMeta).catch(() => setMeta(null))
    community.priceReports().then((r) => setCrowd(r.foods)).catch(() => setCrowd({}))
    // Opened from a shared link (?plan=ID): load that plan once.
    const id = new URLSearchParams(window.location.search).get('plan')
    if (id && storageKey === CONSUMER_KEY) {
      community
        .getPlan(id)
        .then((r) => {
          // Keep the visitor's own plan so that looking at a shared one never loses it.
          const own = localStorage.getItem(OWN_PLAN_KEY) ?? (hadPlan.current ? JSON.stringify(initial.current) : null)
          if (own) {
            localStorage.setItem(OWN_PLAN_KEY, own)
            setOwnPlan(own)
          }
          setPlan(readPlan(r.data))
        })
        .catch(() => undefined)
        .finally(() => {
          const q = new URLSearchParams(window.location.search)
          q.delete('plan')
          window.history.replaceState(null, '', q.toString() ? `?${q}` : window.location.pathname)
        })
    }
  }, [storageKey])

  const members = useMemo(() => effectiveMembers(plan), [plan])
  const people = members.length
  const meals = people * plan.mealsPerDay * plan.days
  const protein = proteinPerMeal(plan)
  /** Kidney disease: the protein figure is a ceiling, so nothing here may suggest eating more. */
  const limited = plan.condition === 'kidney'

  useEffect(() => {
    try {
      localStorage.setItem(storageKey, JSON.stringify(plan))
    } catch {
      /* storage unavailable */
    }
  }, [plan, storageKey])

  const { dishes, menu, foods: ingById, busy, error } = useMenu(plan, ingredients, baselines)
  const nameOf = (id: string) =>
    foodName(id, lang, ingById[id]?.name ?? id)
  const priceOf = (id: string) => priceFor(plan, ingById, id)
  const qty = (id: string, g: number) => quantity(id, g, lang)

  const shopping = menu?.rows ?? []
  // Printed rows add up exactly to the printed total. Food already at home costs nothing more.
  const toBuy = shopping.filter((v) => !plan.pantry.includes(v.id))
  const rounded = roundToTotal(toBuy.map((v) => v.cost))
  const rowCost = Object.fromEntries(toBuy.map((v, i) => [v.id, rounded[i]]))
  const planCost = toBuy.reduce((s, v) => s + v.cost, 0)
  const left = plan.budget - planCost
  const enough = menu !== null && left >= -0.5
  const spentPct = plan.budget > 0 ? (planCost / plan.budget) * 100 : 100
  const minPerDay = menu ? menu.minCost / plan.days : 0
  const affordableDays = minPerDay > 0 ? Math.floor(plan.budget / minPerDay) : 0
  const asked = [plan.fishMeals, plan.eggMeals, plan.chickenMeals].some((v) => v) || Object.keys(plan.swaps).length > 0
  // Each dish on the menu once, with how often it is cooked in the whole plan.
  const used = Object.values(
    (menu?.week ?? []).reduce<Record<string, { dish: NonNullable<typeof menu>['week'][number][number]; times: number }>>((acc, day, d) => {
      for (const dish of day) acc[dish.id] = { dish, times: (acc[dish.id]?.times ?? 0) + menu!.repeats[d] }
      return acc
    }, {})
  )

  const showPlan = view !== 'shopping'
  const showShopping = view !== 'plan'
  const loadingFirst = busy && !menu

  const sharePlan = async () => {
    setShareError(false)
    try {
      const { id } = await community.savePlan(plan, institution ? 'canteen' : 'household')
      const url = `${window.location.origin}/?plan=${id}`
      const qr = await QRCode.toDataURL(url, { margin: 1, width: 200 })
      setShare({ url, qr })
      navigator.clipboard?.writeText(url).catch(() => undefined)
    } catch {
      setShareError(true)
    }
  }

  // One answer per dish per device.
  const [rated, setRated] = useState<Record<string, 1 | -1 | 'sent'>>(() => {
    try {
      return JSON.parse(localStorage.getItem('sampurna.feedback') ?? '{}')
    } catch {
      return {}
    }
  })
  const sendFeedback = (dish: string, rating: 1 | -1, reason?: string) => {
    const next = { ...rated, [dish]: reason || rating === 1 ? ('sent' as const) : rating }
    setRated(next)
    try {
      localStorage.setItem('sampurna.feedback', JSON.stringify(next))
    } catch {
      /* ignore */
    }
    if (rating === 1 || reason) community.feedback({ dish, rating, reason, lang }).catch(() => undefined)
  }

  const [reported, setReported] = useState<Record<string, number>>({})
  const reportPrice = (id: string, price: number) => {
    if (!(price > 0)) return
    community
      .reportPrice(id, price)
      .then(() => setReported((r) => ({ ...r, [id]: price })))
      .catch(() => undefined)
  }

  const readAloud = () => {
    if (!('speechSynthesis' in window)) return
    const items = shopping
      .filter((v) => !plan.pantry.includes(v.id))
      .map((v) => `${nameOf(v.id)}, ${qty(v.id, v.grams)}`)
    const text = `${tr('Shopping list', 'বাজারের তালিকা')}. ${items.join('. ')}. ${tr('Total', 'মোট')} ${Math.round(planCost)} ${tr('taka', 'টাকা')}.`
    const u = new SpeechSynthesisUtterance(text)
    u.lang = lang === 'bn' ? 'bn-BD' : 'en-IN'
    window.speechSynthesis.cancel()
    window.speechSynthesis.speak(u)
  }

  /* ---------- pieces ---------- */

  const household = (
    <Card>
      <CardHeader
        icon={Users}
        title={plan.counts ? tr('How many people a day?', 'দিনে কতজন খাবেন?') : tr('Who is eating?', 'কারা খাবেন?')}
      />
      {plan.counts ? (
        <div className="space-y-2">
          {KINDS.map((k) => (
            <label key={k.kind} className="flex items-center justify-between gap-3">
              <span className="text-sm text-ink-2">{tr(k.en, k.bn)}</span>
              <input
                type="number"
                min={0}
                max={50000}
                value={plan.counts?.[k.kind] ?? 0}
                onChange={(e) => {
                  const v = Math.max(0, Math.min(50000, parseInt(e.target.value, 10) || 0))
                  update({ counts: { ...plan.counts, [k.kind]: v } })
                }}
                className="no-spin h-10 w-28 rounded-xl border border-line-strong bg-canvas px-3 text-right text-sm font-semibold text-ink tabular-nums outline-none focus:border-brand"
              />
            </label>
          ))}
          <p className="pt-1 text-xs text-ink-3">
            {tr(`${n0(people)} people a day`, `দিনে ${n0(people)} জন`)} ·{' '}
            {tr(`${n0(householdNeed(members) / Math.max(1, people))} g protein each on average`, `গড়ে জনপ্রতি ${n0(householdNeed(members) / Math.max(1, people))} গ্রাম প্রোটিন`)}
          </p>
        </div>
      ) : (
        <ProteinAdvisor lang={lang} members={plan.members} onChange={(members) => update({ members })} condition={plan.condition} sharePct={limited ? undefined : planSharePct(plan)} />
      )}
    </Card>
  )

  const budgetCard = (
    <Card>
      <CardHeader icon={Wallet} title={tr('Time and money', 'সময় ও টাকা')} />
      <div className="grid grid-cols-2 gap-3">
        <div>
          <FieldLabel>{tr('Days', 'দিন')}</FieldLabel>
          <Segmented
            size="lg"
            value={String(plan.days)}
            options={Array.from(new Set([7, 14, 30, plan.days]))
              .sort((a, b) => a - b)
              .map((d) => [String(d), n0(d)] as const)}
            onChange={(v) => update({ days: Number(v) })}
          />
        </div>
        <div>
          <FieldLabel>{tr('Meals a day', 'দিনে কয় বেলা')}</FieldLabel>
          <Segmented
            size="lg"
            value={String(plan.mealsPerDay)}
            options={[
              ['1', n0(1)],
              ['2', n0(2)],
              ['3', n0(3)],
            ]}
            onChange={(v) => update({ mealsPerDay: Number(v) })}
          />
        </div>
      </div>
      <div className="mt-4">
        <FieldLabel>{tr('Money you can spend', 'খরচ করতে পারবেন')}</FieldLabel>
        <div className="flex h-11 items-center rounded-xl border border-line-strong bg-canvas px-3 focus-within:border-brand focus-within:ring-2 focus-within:ring-brand/20">
          <span className="text-base font-semibold text-ink-3">৳</span>
          <NumberInput
            aria-label={tr('Money to spend', 'খরচের টাকা')}
            min={0}
            max={100000000}
            step={50}
            value={plan.budget}
            onChange={(v) => update({ budget: v ?? 0 })}
            className="no-spin w-full bg-transparent px-2 text-lg font-semibold text-ink tabular-nums outline-none"
          />
        </div>
        <p className="mt-1.5 text-xs text-ink-3">
          {tr(`For ${n0(meals)} meals in total`, `মোট ${n0(meals)} বেলার খাবারের জন্য`)}
        </p>
      </div>

      <div className="mt-5">
        <AnimalPicker lang={lang} plan={plan} onChange={update} />
      </div>

      <details className="group mt-5 border-t border-line pt-4">
        <summary className="flex cursor-pointer list-none items-center gap-1.5 text-sm font-medium text-ink-2 [&::-webkit-details-marker]:hidden">
          <SlidersHorizontal className="h-4 w-4" />
          {tr('More options', 'আরও অপশন')}
          <ChevronDown className="ml-auto h-4 w-4 text-ink-3 transition group-open:rotate-180" />
        </summary>
        <div className="mt-4 space-y-4">
          <div>
            <FieldLabel>{tr('What to plan', 'কী পরিকল্পনা করবেন')}</FieldLabel>
            <Segmented
              value={plan.fullMeal ? 'full' : 'protein'}
              options={[
                ['full', tr('Whole meal', 'পুরো খাবার')],
                ['protein', tr('Protein dish only', 'শুধু প্রোটিন পদ')],
              ]}
              onChange={(v) => update({ fullMeal: v === 'full' })}
            />
            <p className="mt-1 text-xs text-ink-3">
              {plan.fullMeal
                ? tr('Adds rice (or ruti) and seasonal vegetables to every meal.', 'প্রতি বেলায় ভাত (বা রুটি) ও মৌসুমি সবজি যোগ হবে।')
                : tr('Only the protein dish; you add your own rice and vegetables.', 'শুধু প্রোটিনের পদ; ভাত-সবজি আপনি যোগ করবেন।')}
            </p>
          </div>
          <div>
            <FieldLabel>
              {tr('Prices', 'দাম')}
              <Hint lang={lang} term="price_tier" />
            </FieldLabel>
            <Segmented
              value={plan.priceTier}
              options={[
                ['open_market', tr('Shop prices', 'দোকানের দাম')],
                ['tcb_subsidized', tr('TCB prices', 'TCB দাম')],
              ]}
              onChange={(v) => update({ priceTier: v })}
            />
          </div>
          <div>
            <FieldLabel>{tr('Allergies — tap to avoid', 'অ্যালার্জি — বাদ দিতে চাপুন')}</FieldLabel>
            <div className="flex flex-wrap gap-2">
              {HOUSEHOLD_ALLERGENS.map((a) => {
                const on = plan.avoidAllergens.includes(a.id)
                return (
                  <Chip
                    key={a.id}
                    active={on}
                    activeTone="danger"
                    onClick={() =>
                      update({
                        avoidAllergens: on ? plan.avoidAllergens.filter((x) => x !== a.id) : [...plan.avoidAllergens, a.id],
                      })
                    }
                  >
                    {on && <X className="h-3 w-3" />}
                    {a[lang]}
                  </Chip>
                )
              })}
            </div>
          </div>
          {plan.excludeIds.length > 0 && (
            <div>
              <FieldLabel>{tr('Foods you skipped — tap to bring back', 'বাদ দেওয়া খাবার — ফেরাতে চাপুন')}</FieldLabel>
              <div className="flex flex-wrap gap-2">
                {plan.excludeIds.map((id) => (
                  <Chip key={id} onClick={() => update({ excludeIds: plan.excludeIds.filter((x) => x !== id) })}>
                    {nameOf(id)}
                    <X className="h-3 w-3" />
                  </Chip>
                ))}
              </div>
            </div>
          )}
        </div>
      </details>
    </Card>
  )

  const moneyCheck = (
    <Card>
      <div className={cx('flex items-start gap-3 rounded-xl p-4', enough ? 'bg-brand-soft' : 'bg-danger-soft')}>
        {enough ? (
          <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-brand" />
        ) : (
          <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-danger" />
        )}
        <div className="min-w-0 flex-1">
          <div className={cx('text-base font-semibold', enough ? 'text-brand' : 'text-danger-ink')}>
            {enough ? tr('You have enough money', 'আপনার টাকা যথেষ্ট') : tr('Not enough money yet', 'টাকা এখনও যথেষ্ট নয়')}
          </div>
          <p className="mt-0.5 text-sm text-ink-2">
            {enough
              ? tr(
                  `This menu uses ${tk(planCost)} of your ${tk(plan.budget)} for ${n0(plan.days)} days.`,
                  `এই মেনুতে ${n0(plan.days)} দিনে আপনার ${tk(plan.budget)}-এর মধ্যে ${tk(planCost)} লাগবে।`
                ) + (left > plan.budget * 0.1 ? tr(` ${tk(left)} is left to save.`, ` ${tk(left)} হাতে থাকবে।`) : '')
              : tr(
                  `${asked ? 'The menu you asked for' : 'The cheapest healthy menu'} costs ${tk(planCost)}: ${tk(-left)} more than you have.`,
                  `${asked ? 'আপনার চাওয়া মেনুতে' : 'সবচেয়ে সস্তা স্বাস্থ্যকর পরিকল্পনায়'} ${tk(planCost)} লাগবে, আপনার বাজেটের চেয়ে ${tk(-left)} বেশি।`
                )}
          </p>
        </div>
      </div>
      <div className="mt-4 h-2 w-full overflow-hidden rounded-full bg-muted" role="presentation">
        <div
          className={cx('h-full rounded-full transition-all', enough ? 'bg-brand-solid' : 'bg-danger-solid')}
          style={{ width: `${Math.min(100, spentPct)}%` }}
        />
      </div>
      {!enough && (
        <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-ink-2">
          <span>{tr('You could:', 'আপনি পারেন:')}</span>
          {asked && (
            <button type="button" className={btn.link} onClick={() => update({ fishMeals: null, eggMeals: null, chickenMeals: null, swaps: {} })}>
              {tr('let the budget choose fish and eggs', 'মাছ-ডিম বাজেট অনুযায়ী ধরুন')}
            </button>
          )}
          {affordableDays > 0 && affordableDays < plan.days && (
            <button type="button" className={btn.link} onClick={() => update({ days: affordableDays })}>
              {tr(`plan ${n0(affordableDays)} days`, `${n0(affordableDays)} দিনের পরিকল্পনা`)}
            </button>
          )}
          {plan.priceTier === 'open_market' && (
            <button type="button" className={btn.link} onClick={() => update({ priceTier: 'tcb_subsidized' })}>
              {tr('use TCB prices', 'TCB দাম ধরুন')}
            </button>
          )}
          <button type="button" className={btn.link} onClick={() => update({ budget: Math.ceil(planCost) })}>
            {tr(`set money to ${tk(Math.ceil(planCost))}`, `টাকা ${tk(Math.ceil(planCost))} করুন`)}
          </button>
        </div>
      )}
      <div className="no-print mt-3 flex flex-wrap items-center justify-between gap-2">
        <button type="button" className={btn.secondary} onClick={sharePlan}>
          <Share2 className="h-3.5 w-3.5" />
          {tr('Share this plan', 'পরিকল্পনা শেয়ার করুন')}
        </button>
      </div>
      {shareError && (
        <p className="mt-2 text-sm text-warn-ink">{tr('Could not save the plan for sharing.', 'শেয়ারের জন্য পরিকল্পনা সংরক্ষণ করা যায়নি।')}</p>
      )}
      {share && (
        <div className="no-print mt-3 flex items-center gap-4 rounded-xl border border-line bg-canvas p-3">
          <img src={share.qr} alt={tr('QR code for the plan link', 'পরিকল্পনার লিংকের QR কোড')} className="h-24 w-24 rounded-lg bg-white p-1" />
          <div className="min-w-0 text-sm">
            <div className="font-medium text-ink">{tr('Link copied', 'লিংক কপি হয়েছে')}</div>
            <a href={share.url} className="block truncate text-xs text-brand hover:underline">
              {share.url}
            </a>
            <p className="mt-1 text-xs text-ink-3">
              {tr('Scan with another phone to open the same plan.', 'অন্য ফোনে স্ক্যান করলে একই পরিকল্পনা খুলবে।')}
            </p>
          </div>
        </div>
      )}
      <p className="mt-3 text-sm text-ink-3">
        {tr(
          `${tk(people ? planCost / plan.days / people : 0, 2)} per person per day`,
          `জনপ্রতি দিনে ${tk(people ? planCost / plan.days / people : 0, 2)}`
        )}
      </p>
    </Card>
  )

  const weekCard = (
    <Card>
      <CardHeader
        icon={CalendarDays}
        title={tr('Your week', 'আপনার সপ্তাহ')}
        subtitle={
          plan.days > 7
            ? tr(`Repeat this week for all ${n0(plan.days)} days.`, `${n0(plan.days)} দিন জুড়ে এই সপ্তাহ বারবার চলবে।`)
            : tr('Every meal comes with rice or ruti and vegetables.', 'প্রতি বেলায় সাথে ভাত বা রুটি ও সবজি থাকবে।')
        }
      />
      {menu && dishes && (
        <>
          <div className="mb-4 flex flex-wrap gap-2">
            {menuHighlights(menu, lang).map((x) => (
              <Badge key={x}>{x}</Badge>
            ))}
          </div>
          <WeekGrid lang={lang} week={menu.week} dishes={dishes} swaps={plan.swaps} onSwap={(swaps) => update({ swaps })} />
        </>
      )}
    </Card>
  )

  const avgDay = menu && averageDay(plan, menu, ingById)

  const g = tr('g', 'গ্রা')
  const strip = (n: Nutrients, complete: boolean) => (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-ink-3 tabular-nums">
      <span>
        <span className="font-semibold text-ink">{n0(n.protein, 1)} {g}</span> {tr('protein', 'প্রোটিন')}
      </span>
      <span>{n0(n.kcal)} kcal</span>
      <span>
        {tr('iron', 'আয়রন')} {n0(n.iron, 1)} mg
      </span>
      <span>
        {tr('zinc', 'জিংক')} {n0(n.zinc, 1)} mg
      </span>
      <span>
        {tr('fibre', 'আঁশ')} {n0(n.fibre, 1)} {g}
      </span>
      {complete && <Badge size="sm">{tr('Complete protein', 'সম্পূর্ণ প্রোটিন')}</Badge>}
    </div>
  )

  const profiles: Array<{ m: (typeof members)[number]; i: number; label: string; count: number }> = plan.counts
    ? KINDS.filter((k) => (plan.counts?.[k.kind] ?? 0) > 0).map((k) => ({
        m: { kind: k.kind },
        i: -1,
        label: tr(k.en, k.bn),
        count: plan.counts?.[k.kind] ?? 0,
      }))
    : members.map((m, i) => ({ m, i, label: memberLabel(members, i, lang), count: 1 }))
  const pctOf = (v: number, need: number) => (need > 0 ? (v / need) * 100 : 0)
  const peopleCard = avgDay && (
    <Card>
      <CardHeader
        icon={HeartPulse}
        title={tr('What each person gets', 'প্রত্যেকে কী পাবেন')}
        subtitle={tr(
          `Per day from this plan (${n0(plan.mealsPerDay)} ${plural(plan.mealsPerDay, 'meal', 'meals')}), as a share of their daily need`,
          `এই পরিকল্পনা থেকে দিনে (${n0(plan.mealsPerDay)} বেলা), দৈনিক চাহিদার কত ভাগ`
        )}
      />
      <ul className="grid gap-x-8 gap-y-5 md:grid-cols-2">
        {profiles.map(({ m, i, label, count }) => {
          const cond = conditionFor(members, m, plan.condition)
          const f = portionFactor(m, members, plan.condition)
          const day = scaleNutrients(avgDay, f)
          const base = DAILY_NEEDS[m.kind]
          const needs = cond === 'anaemia' ? { ...base, iron: base.iron * 1.5 } : base
          const pNeed = memberNeed(m, cond)
          return (
            <li key={`${label}-${i}`}>
              <div className="mb-2 flex items-baseline justify-between gap-2">
                <span className="font-medium text-ink">
                  {label}
                  {count > 1 && <span className="ml-1.5 text-xs font-normal text-ink-3">× {n0(count)}</span>}
                  {i === 0 && plan.condition !== 'none' && (
                    <Badge tone="warn" size="sm" className="ml-2">
                      {tr(CONDITIONS.find((c) => c.id === plan.condition)!.en, CONDITIONS.find((c) => c.id === plan.condition)!.bn)}
                    </Badge>
                  )}
                </span>
                <span className="text-xs text-ink-3 tabular-nums">
                  {tr(
                    `about ${n0(day.protein / plan.mealsPerDay)} g protein per meal`,
                    `প্রতি বেলায় প্রোটিন প্রায় ${n0(day.protein / plan.mealsPerDay)} গ্রা`
                  )}
                </span>
              </div>
              <div className="space-y-2">
                <Meter
                  label={tr('Protein', 'প্রোটিন')}
                  value={`${n0(day.protein)} / ${n0(pNeed)} ${g} · ${n0(pctOf(day.protein, pNeed))}%`}
                  pct={pctOf(day.protein, pNeed)}
                  good={PLAN_SHARE * 100 - 5}
                />
                {cond === 'kidney' && day.protein > pNeed + 0.5 && (
                  <p className="rounded-lg bg-danger-soft px-3 py-2 text-xs text-danger-ink">
                    {tr(
                      'Over the daily protein limit. Plan fewer meals, or fewer eggs and fish, and ask the treating doctor.',
                      'দৈনিক প্রোটিনের সীমা ছাড়িয়ে গেছে। বেলা, ডিম বা মাছ কমান এবং চিকিৎসকের পরামর্শ নিন।'
                    )}
                  </p>
                )}
                <div className={'grid grid-cols-2 gap-x-4 gap-y-2'}>
                  <Meter
                    compact
                    label={tr('Iron', 'আয়রন')}
                    value={institution ? `${n0(day.iron, 1)} mg · ${n0(pctOf(day.iron, needs.iron))}%` : `${n0(pctOf(day.iron, needs.iron))}%`}
                    pct={pctOf(day.iron, needs.iron)}
                    good={40}
                  />
                  <Meter
                    compact
                    label={tr('Energy', 'শক্তি')}
                    value={institution ? `${n0(day.kcal)} kcal · ${n0(pctOf(day.kcal, needs.kcal))}%` : `${n0(pctOf(day.kcal, needs.kcal))}%`}
                    pct={pctOf(day.kcal, needs.kcal)}
                    good={0}
                  />
                  {institution && (
                    <>
                      <Meter
                        compact
                        label={tr('Zinc', 'জিংক')}
                        value={`${n0(day.zinc, 1)} mg · ${n0(pctOf(day.zinc, needs.zinc))}%`}
                        pct={pctOf(day.zinc, needs.zinc)}
                        good={40}
                      />
                      <Meter
                        compact
                        label={tr('Fibre', 'আঁশ')}
                        value={`${n0(day.fibre, 1)} g · ${n0(pctOf(day.fibre, needs.fibre))}%`}
                        pct={pctOf(day.fibre, needs.fibre)}
                        good={40}
                      />
                    </>
                  )}
                </div>
              </div>
            </li>
          )
        })}
      </ul>
      <p className="mt-5 border-t border-line pt-3 text-xs text-ink-3">
        {limited &&
          tr(
            'With kidney disease the protein figure is a daily limit, not a goal. This plan already uses most of it: do not add other protein foods unless the treating doctor says so. ',
            'কিডনি রোগে প্রোটিনের এই অঙ্ক দৈনিক সর্বোচ্চ সীমা, লক্ষ্য নয়। এই পরিকল্পনাতেই সীমার বেশির ভাগ পূরণ হয়: চিকিৎসক না বললে অন্য প্রোটিন খাবার যোগ করবেন না। '
          )}
        {tr(
          `${limited ? '' : `The figures cover the planned meals only; other food in the day adds more. `}Energy mostly comes from rice and oil, so a low energy % here is expected. Needs are approximate reference values, not medical advice.`,
          `${limited ? '' : `এখানে শুধু পরিকল্পনার বেলাগুলোর হিসাব; দিনের অন্য খাবার থেকে আরও আসে। `}শক্তি মূলত ভাত ও তেল থেকে আসে, তাই এখানে শক্তির % কম হওয়াই স্বাভাবিক। চাহিদাগুলো আনুমানিক — চিকিৎসা পরামর্শ নয়।`
        )}
      </p>
    </Card>
  )

  // Canteen / school impact compared with serving chicken for the same protein.
  const sum = (f: (d: (typeof used)[number]['dish']) => number) => used.reduce((x, u) => x + f(u.dish) * u.times * people, 0)
  const chickenCost = sum((d) => d.chicken?.cost ?? 0)
  const dishCo2 = sum((d) => d.score.co2e_g)
  const chickenCo2 = sum((d) => d.chicken?.co2 ?? 0)
  const dishCost = sum((d) => d.score.cost_bdt)
  const proteinKg = sum((d) => d.score.total_protein_g) / 1000
  const impactCard = institution && menu && (
    <Card tone="brand">
      <CardHeader
        icon={HeartPulse}
        title={tr('Impact of this plan', 'এই পরিকল্পনার প্রভাব')}
        subtitle={tr('Compared with chicken giving the same protein', 'একই প্রোটিন মুরগি থেকে দিলে তার তুলনায়')}
      />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[
          [tr('Meals served', 'পরিবেশিত খাবার'), n0(meals)],
          [tr('Protein delivered', 'প্রোটিন সরবরাহ'), `${n0(proteinKg, 1)} kg`],
          [tr('Money saved', 'টাকা সাশ্রয়'), tk(Math.max(0, chickenCost - dishCost))],
          [tr('CO₂ avoided', 'CO₂ কমেছে'), `${n0(Math.max(0, chickenCo2 - dishCo2) / 1000, 1)} kg`],
        ].map(([label, value]) => (
          <div key={label} className="rounded-xl bg-surface p-3">
            <div className="text-xs text-ink-3">{label}</div>
            <div className="mt-1 text-lg font-semibold text-ink tabular-nums">{value}</div>
          </div>
        ))}
      </div>
      <p className="mt-3 text-xs text-ink-3">
        {tr(
          `${tk(people ? planCost / plan.days / people : 0, 2)} per person per day. Use these figures in reports to donors and CSR partners.`,
          `জনপ্রতি দিনে ${tk(people ? planCost / plan.days / people : 0, 2)}। দাতা ও CSR অংশীদারদের রিপোর্টে এই হিসাব ব্যবহার করুন।`
        )}
      </p>
    </Card>
  )

  const recipesCard = (
    <Card>
      <CardHeader
        icon={CookingPot}
        title={tr('How to cook', 'কীভাবে রান্না করবেন')}
        subtitle={tr(
          `Amounts per person per meal, weighed dry · ${n0(protein)} g protein each`,
          `জনপ্রতি এক বেলায়, শুকনো ওজনে · প্রতিটিতে ${n0(protein)} গ্রাম প্রোটিন`
        )}
      />
      <div className="space-y-5">
        {used.map(({ dish: r, times }) => {
          return (
            <div key={r.id}>
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <h4 className="font-semibold text-ink">
                  {dishName(r, lang)}{' '}
                  <span className="text-xs font-normal text-ink-3">{tr(`· ${times} ${plural(times, 'meal', 'meals')}`, `· ${n0(times)} বেলা`)}</span>
                </h4>
                <span className="text-xs text-ink-3">
                  {r.score.items.map((i) => foodAmount(i.id, i.grams, lang)).join(' · ')}
                </span>
              </div>
              <div className="mt-1.5 rounded-lg bg-canvas px-3 py-2">{strip(mealNutrients(r.score), r.score.is_complete_protein)}</div>
              {(() => {
                const dish = dishName(r, 'en')
                const state = rated[dish]
                return (
                  <div className="no-print mt-2 flex flex-wrap items-center gap-2 text-xs text-ink-3">
                    {state === 'sent' ? (
                      <span className="text-brand">{tr('Thanks for telling us!', 'জানানোর জন্য ধন্যবাদ!')}</span>
                    ) : state === -1 ? (
                      <>
                        <span>{tr('What was the problem?', 'সমস্যা কী ছিল?')}</span>
                        {(
                          [
                            ['cost', tr('Too expensive', 'বেশি দাম')],
                            ['taste', tr("Didn't like the taste", 'স্বাদ ভালো লাগেনি')],
                            ['availability', tr("Couldn't find the food", 'খাবার পাইনি')],
                            ['time', tr('Takes too long', 'অনেক সময় লাগে')],
                          ] as const
                        ).map(([id, label]) => (
                          <Chip key={id} onClick={() => sendFeedback(dish, -1, id)}>
                            {label}
                          </Chip>
                        ))}
                      </>
                    ) : (
                      <>
                        <span>{tr('Cooked it?', 'রান্না করেছেন?')}</span>
                        <button type="button" aria-label={tr('Liked it', 'ভালো লেগেছে')} onClick={() => sendFeedback(dish, 1)} className="rounded-full border border-line-strong p-1.5 hover:border-brand hover:text-brand">
                          <ThumbsUp className="h-3.5 w-3.5" />
                        </button>
                        <button type="button" aria-label={tr("Didn't like it", 'ভালো লাগেনি')} onClick={() => sendFeedback(dish, -1)} className="rounded-full border border-line-strong p-1.5 hover:border-danger hover:text-danger">
                          <ThumbsDown className="h-3.5 w-3.5" />
                        </button>
                      </>
                    )}
                  </div>
                )
              })()}
              <CookSteps lang={lang} foods={r.score.items.map((i) => i.id)} />
            </div>
          )
        })}
      </div>
    </Card>
  )

  // Eggs are priced by the piece, as in the shop; the plan always keeps prices per kg.
  const perUnit = (id: string) => (id === 'egg_farm' ? EGG_G / 1000 : 1)
  const unit = (id: string) => (id === 'egg_farm' ? tr('egg', 'টি') : id === 'milk' ? tr('litre', 'লিটার') : tr('kg', 'কেজি'))
  const priceBox = (id: string) => (
    <span className="inline-flex items-center gap-1 text-ink-3">
      ৳
      <NumberInput
        min={1}
        max={100000}
        aria-label={tr(`Price per ${unit(id)}: ${nameOf(id)}`, `${nameOf(id)}: প্রতি ${unit(id)} দাম`)}
        value={Math.round(priceOf(id) * perUnit(id) * 100) / 100}
        onChange={(p) => {
          // An empty box goes back to the listed price.
          const { [id]: _old, ...rest } = plan.myPrices
          update({ myPrices: p === undefined ? rest : { ...rest, [id]: p / perUnit(id) } })
        }}
        className={cx(
          'no-spin w-16 rounded-lg border px-2 py-1 text-right text-sm text-ink tabular-nums outline-none focus:border-brand',
          plan.myPrices[id] ? 'border-brand bg-brand-soft' : 'border-line-strong bg-canvas'
        )}
      />
      <span className="w-9 text-left text-xs">/{unit(id)}</span>
    </span>
  )

  const shoppingCard = (
    <Card>
      <CardHeader
        icon={ShoppingBasket}
        title={institution ? tr('Purchase order', 'ক্রয় আদেশ') : tr('Shopping list', 'বাজারের তালিকা')}
        subtitle={tr(
          `${n0(people)} ${plural(people, 'person', 'people')} · ${n0(plan.days)} ${plural(plan.days, 'day', 'days')} · ${n0(meals)} ${plural(meals, 'meal', 'meals')}`,
          `${n0(people)} জন · ${n0(plan.days)} দিন · ${n0(meals)} বেলা`
        )}
        right={
          'speechSynthesis' in window && !institution ? (
            <button type="button" onClick={readAloud} className={cx(btn.secondary, 'no-print')}>
              <Volume2 className="h-3.5 w-3.5" />
              {tr('Read aloud', 'শুনুন')}
            </button>
          ) : undefined
        }
      />
      <div className={table.wrap}>
        <table className={table.table}>
          <thead>
            <tr className={table.headRow}>
              <th className={cx(table.th, 'no-print w-10 text-center')} title={tr('Already have it', 'আগে থেকেই আছে')}>
                {tr('Have', 'আছে')}
              </th>
              <th className={table.th}>{tr('Food', 'খাবার')}</th>
              <th className={cx(table.th, 'text-right')}>{tr('Buy', 'কিনুন')}</th>
              <th className={cx(table.th, 'no-print hidden text-right sm:table-cell')}>
                {institution ? tr('Supplier price', 'সরবরাহকারীর দাম') : tr('Price', 'দাম')}
              </th>
              <th className={cx(table.th, 'hidden text-right sm:table-cell')}>{tr('Cost', 'খরচ')}</th>
            </tr>
          </thead>
          <tbody className={table.body}>
            {shopping.map((v) => {
              const id = v.id
              const info = FOOD_INFO[id]
              const open = openRow === id
              const have = plan.pantry.includes(id)
              return [
                <tr key={id} className={cx(have && 'opacity-45 print:hidden')}>
                  <td className={cx(table.td, 'no-print text-center')}>
                    <input
                      type="checkbox"
                      checked={have}
                      aria-label={tr(`I already have ${nameOf(id)}`, `${nameOf(id)} আগে থেকেই আছে`)}
                      onChange={() =>
                        update({ pantry: have ? plan.pantry.filter((x) => x !== id) : [...plan.pantry, id] })
                      }
                      className="h-4 w-4 accent-brand"
                    />
                  </td>
                  <td className={table.td}>
                    <button
                      type="button"
                      aria-expanded={open}
                      onClick={() => setOpenRow(open ? null : id)}
                      className="flex items-center gap-2.5 text-left"
                    >
                      <span className="text-lg leading-none" aria-hidden>
                        {info?.emoji ?? ''}
                      </span>
                      <span className="min-w-0">
                        <span className={cx('block text-sm font-medium text-ink', have && 'line-through')}>{nameOf(id)}</span>
                        {!institution && (
                          <span className="block text-xs text-ink-3">
                            {v.meals ? tr(`for ${v.meals} ${plural(v.meals, 'meal', 'meals')}`, `${n0(v.meals)} বেলার জন্য`) : tr('every day', 'রোজ')}
                          </span>
                        )}
                        <span className="no-print block text-xs text-ink-3 tabular-nums sm:hidden">
                          {shopPrice(id, priceOf(id), lang)}
                        </span>
                      </span>
                      <ChevronDown className={cx('no-print h-4 w-4 shrink-0 text-ink-3 transition', open && 'rotate-180')} />
                    </button>
                  </td>
                  <td className={cx(table.td, 'text-right text-sm font-semibold whitespace-nowrap tabular-nums')}>
                    {qty(id, v.grams)}
                    <span className="block text-brand sm:hidden">{tk(rowCost[id] ?? v.cost)}</span>
                  </td>
                  <td className={cx(table.td, 'no-print hidden text-right sm:table-cell')}>{priceBox(id)}</td>
                  <td className={cx(table.td, 'hidden text-right text-sm font-semibold whitespace-nowrap tabular-nums sm:table-cell')}>
                    {tk(rowCost[id] ?? v.cost)}
                  </td>
                </tr>,
                open && (
                  <tr key={`${id}-info`} className="no-print">
                    <td colSpan={5} className="bg-canvas px-4 py-4">
                      <div className="mb-3 flex items-center gap-2 text-sm text-ink-2 sm:hidden">
                        {tr('Your price', 'আপনার দাম')} {priceBox(id)}
                      </div>
                      {info?.what_en && (
                        <div className="max-w-2xl space-y-1.5 text-sm text-ink-2">
                          <p>{tr(info.what_en, info.what_bn)}</p>
                          <p>{tr(info.why_en, info.why_bn)}</p>
                          {!v.verified && (
                            <p className="text-xs text-warn-ink">
                              {tr('Price is an estimate — check your local shop.', 'দাম আনুমানিক — স্থানীয় দোকানে যাচাই করুন।')}
                            </p>
                          )}
                        </div>
                      )}
                      {crowd[id] && (
                        <p className="mt-2 text-xs text-ink-3">
                          {tr(
                            `Others paid about ${shopPrice(id, crowd[id].median, lang)} recently (${n0(crowd[id].reports)} reports).`,
                            `সম্প্রতি অন্যরা প্রায় ${shopPrice(id, crowd[id].median, lang)} দিয়েছেন (${n0(crowd[id].reports)}টি তথ্য)।`
                          )}
                        </p>
                      )}
                      {ingById[id] && (
                        <form
                          className="mt-3 flex flex-wrap items-center gap-2 text-xs text-ink-2"
                          onSubmit={(e) => {
                            e.preventDefault()
                            const v = parseFloat(new FormData(e.currentTarget).get('price') as string)
                            reportPrice(id, v / perUnit(id))
                          }}
                        >
                          {reported[id] ? (
                            <span className="text-brand">
                              {tr(`Thanks! You reported ${shopPrice(id, reported[id], lang)}.`, `ধন্যবাদ! আপনি ${shopPrice(id, reported[id], lang)} জানিয়েছেন।`)}
                            </span>
                          ) : (
                            <>
                              <span>{tr(`What did you pay per ${unit(id)}?`, `প্রতি ${unit(id)} কত দিয়েছেন?`)}</span>
                              <input
                                name="price"
                                type="number"
                                min={1}
                                className="no-spin h-8 w-20 rounded-lg border border-line-strong bg-surface px-2 text-right tabular-nums outline-none focus:border-brand"
                              />
                              <button type="submit" className={btn.secondary}>
                                {tr('Share price', 'দাম জানান')}
                              </button>
                            </>
                          )}
                        </form>
                      )}
                      {id !== 'veg' && (
                      <button
                        type="button"
                        className={cx(btn.secondary, 'mt-3')}
                        onClick={() => {
                          setOpenRow(null)
                          update({ excludeIds: [...plan.excludeIds, id] })
                        }}
                      >
                        <X className="h-3.5 w-3.5" />
                        {tr("I can't buy this — replace it", 'এটা পাই না — বদলে দিন')}
                      </button>
                      )}
                    </td>
                  </tr>
                ),
              ]
            })}
          </tbody>
          <tfoot>
            <tr className="border-t border-line-strong">
              <td className="no-print" />
              <td className={cx(table.td, 'text-sm font-semibold')}>{tr('Total', 'মোট')}</td>
              <td className={cx(table.td, 'text-right text-sm font-semibold whitespace-nowrap tabular-nums')}>
                <span className="block text-base text-brand sm:hidden">{tk(planCost)}</span>
              </td>
              <td className="no-print hidden sm:table-cell" />
              <td className={cx(table.td, 'hidden text-right text-base sm:table-cell font-semibold whitespace-nowrap text-brand tabular-nums')}>
                {tk(planCost)}
              </td>
            </tr>
          </tfoot>
        </table>
      </div>
      {plan.fromPhoto.length > 0 && <ItemTable lang={lang} ids={plan.fromPhoto} people={people} onRemove={(id) => update({ fromPhoto: plan.fromPhoto.filter((x) => x !== id) })} />}
      <p className="mt-3 text-xs text-ink-3">{tr('Oil, onion, salt and spices are not counted here.', 'তেল, পেঁয়াজ, লবণ ও মসলা এই হিসাবে ধরা নেই।')}</p>
      {meta?.updated && (
        <p className={cx('mt-3 text-xs', meta.stale ? 'text-warn-ink' : 'text-ink-3')}>
          {tr(
            `Prices checked ${new Date(meta.updated).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })}.`,
            `দাম যাচাই: ${new Date(meta.updated).toLocaleDateString('bn-BD', { day: 'numeric', month: 'long', year: 'numeric' })}।`
          )}{' '}
          {meta.stale &&
            tr(
              'These prices are more than 2 months old — check your shop and change them below.',
              'দামগুলো ২ মাসের বেশি পুরোনো — দোকানে যাচাই করে নিচে বদলে নিন।'
            )}
        </p>
      )}
      <p className="no-print mt-3 text-xs text-ink-3">
        {tr(
          'Tick “Have” for food already at home. Tap a food to learn what it is. Different price where you shop? Change it — every total updates.',
          'ঘরে থাকা খাবারে “আছে” টিক দিন। কোনো খাবারে চাপ দিয়ে জানুন এটা কী। আপনার দোকানে দাম আলাদা? বদলে দিন — সব হিসাব বদলে যাবে।'
        )}{' '}
        {Object.keys(plan.myPrices).length > 0 && (
          <button type="button" className={btn.link} onClick={() => update({ myPrices: {} })}>
            {tr('Reset prices', 'দাম আগের মতো করুন')}
          </button>
        )}
      </p>
    </Card>
  )

  const allergensIn = Array.from(
    new Set(used.flatMap((u) => u.dish.score.allergens_present.filter((a) => a && a !== 'none')))
  )

  const printPlan = () => {
    const body = document.body
    const done = () => {
      body.classList.remove('print-report')
      window.removeEventListener('afterprint', done)
    }
    body.classList.add('print-report')
    window.addEventListener('afterprint', done)
    window.print()
  }

  /* ---------- layout ---------- */

  const status = (
    <>
      {ownPlan && (
        <Card tone="brand">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm text-ink-2">
              {tr('You are looking at a shared plan. Your own plan is kept.', 'আপনি শেয়ার করা একটি পরিকল্পনা দেখছেন। আপনার নিজেরটি রাখা আছে।')}
            </p>
            <div className="flex flex-wrap gap-2">
              <button type="button" className={btn.primary} onClick={() => closeShared(true)}>
                {tr('Back to my plan', 'আমার পরিকল্পনায় ফিরুন')}
              </button>
              <button type="button" className={btn.secondary} onClick={() => closeShared(false)}>
                {tr('Use this one instead', 'এটিই ব্যবহার করব')}
              </button>
            </div>
          </div>
        </Card>
      )}
      {error && (
        <Card tone="warn">
          <p className="text-sm text-warn-ink">
            {tr('Could not reach the calculator. Is the server running?', 'হিসাব সার্ভারে পৌঁছানো যায়নি। সার্ভার চালু আছে কি?')}
          </p>
        </Card>
      )}
      {!busy && !error && dishes && ingredients.length > 0 && !menu && (
        <Card tone="warn">
          <p className="flex items-start gap-3 text-sm text-warn-ink">
            <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0" />
            {tr(
              'No healthy plan is possible with these choices. Bring back skipped foods or remove an allergy filter under “More options”.',
              'এই শর্তে স্বাস্থ্যকর পরিকল্পনা সম্ভব নয়। “আরও অপশন”-এ বাদ দেওয়া খাবার ফেরান বা অ্যালার্জি ফিল্টার সরান।'
            )}
          </p>
        </Card>
      )}
    </>
  )

  const results =
    loadingFirst ? (
      <div className="space-y-6">
        <Skeleton className="h-36" />
        <Skeleton className="h-64" />
      </div>
    ) : menu ? (
      <div className={cx('space-y-6 transition-opacity', busy && 'opacity-60')}>
        {showPlan && moneyCheck}
        {showPlan && weekCard}
        {showPlan && impactCard}
        {showPlan && peopleCard}
        {showShopping && shoppingCard}
        {showShopping && recipesCard}
        {allergensIn.length > 0 && (
          <p className="text-xs text-ink-3">
            <Badge tone="warn">
              {tr('Contains', 'রয়েছে')}:{' '}
              {allergensIn.map((a) => HOUSEHOLD_ALLERGENS.find((x) => x.id === a)?.[lang] ?? a).join(', ')}
            </Badge>
          </p>
        )}
        {view === 'plan' && onNavigate && <ReviewCard lang={lang} plan={plan} onOpen={() => onNavigate('review')} />}
        {view === 'plan' && onNavigate && (
          <div className="flex justify-end">
            <button type="button" className={btn.primary} onClick={() => onNavigate('shopping')}>
              <ShoppingBasket className="h-4 w-4" />
              {tr('See shopping list', 'বাজারের তালিকা দেখুন')}
            </button>
          </div>
        )}
      </div>
    ) : null

  if (view === 'shopping') {
    return (
      <div className="space-y-6">
        <div className="no-print flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm text-ink-2">
            {tr(
              `For ${n0(people)} ${plural(people, 'person', 'people')}, ${n0(plan.days)} ${plural(plan.days, 'day', 'days')}, ${n0(plan.mealsPerDay)} ${plural(plan.mealsPerDay, 'meal', 'meals')} a day.`,
              `${n0(people)} জন, ${n0(plan.days)} দিন, দিনে ${n0(plan.mealsPerDay)} বেলা।`
            )}{' '}
            {onNavigate && (
              <button type="button" className={btn.link} onClick={() => onNavigate('plan')}>
                {tr('Change plan', 'পরিকল্পনা বদলান')}
              </button>
            )}
          </p>
          <button type="button" onClick={printPlan} className={btn.secondary} disabled={!menu}>
            <Printer className="h-3.5 w-3.5" />
            {tr('Print list', 'তালিকা প্রিন্ট')}
          </button>
        </div>
        {status}
        <div className="print-area">
          {results}
        </div>
      </div>
    )
  }

  return (
    <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12">
      <div className="no-print space-y-6 lg:col-span-5 xl:col-span-4">
        {household}
        {budgetCard}
      </div>
      <div className="space-y-6 lg:col-span-7 xl:col-span-8">
        {institution && (
          <div className="no-print flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm text-ink-2">
              {tr(
                `Daily need ${n0(householdNeed(members, plan.condition))} g · plan gives ${n0(protein)} g per person per meal`,
                `দৈনিক চাহিদা ${n0(householdNeed(members, plan.condition))} গ্রাম · জনপ্রতি এক বেলায় ${n0(protein)} গ্রাম`
              )}
            </p>
            <button type="button" onClick={printPlan} className={btn.secondary} disabled={!menu}>
              <Printer className="h-3.5 w-3.5" />
              {tr('Export plan', 'পরিকল্পনা এক্সপোর্ট')}
            </button>
          </div>
        )}
        {status}
        <div className="print-area">
          {results}
        </div>
      </div>
      {/* Mobile: total always in reach */}
      {menu && (
        <div
          className={cx(
            'no-print fixed inset-x-0 z-20 border-t border-line bg-surface/95 px-4 py-3 backdrop-blur lg:hidden',
            aboveNav ? 'bottom-[calc(4rem+env(safe-area-inset-bottom))]' : 'bottom-0 pb-[max(0.75rem,env(safe-area-inset-bottom))]'
          )}
        >
          <div className="flex items-center justify-between text-sm">
            <span className="text-ink-2">
              {tr('Total', 'মোট')} · {n0(plan.days)} {tr('days', 'দিন')}
            </span>
            <span className={cx('text-base font-semibold tabular-nums', enough ? 'text-brand' : 'text-danger')}>
              {tk(planCost)} / {tk(plan.budget)}
            </span>
          </div>
        </div>
      )}
    </div>
  )
}
