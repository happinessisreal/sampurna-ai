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
import { ALLERGEN_OPTIONS } from '../../i18n'
import { Hint } from '../Hint'
import { Badge, Card, CardHeader, Chip, FieldLabel, Meter, NumberBadge, NumberInput, Segmented, Skeleton, btn, cx, table } from '../ui'
import type { Ingredient, Lang } from '../../types'
import { ProteinAdvisor } from './ProteinAdvisor'
import { dishName, fetchRecipes, priceFor, schedule, sideFoodsPerDay, type Recipe } from './planMath'
import {
  CONDITIONS,
  CONSUMER_KEY,
  DAILY_NEEDS,
  KINDS,
  DEFAULT_PLAN,
  EGG_G,
  FISH_G,
  OWN_PLAN_KEY,
  PLAN_SHARE,
  SIDE_RICE_G,
  SIDE_VEG_G,
  VEG,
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
  scaleNutrients,
  type Nutrients,
  type Plan,
} from './household'

export type PlannerView = 'plan' | 'shopping' | 'all'

/** Nutrients in `grams` of a food from the ingredient table (per-100 g values). */
function perGrams(ing: Ingredient | undefined, grams: number): Nutrients {
  if (!ing || grams <= 0) return { grams: 0, protein: 0, kcal: 0, iron: 0, zinc: 0, fibre: 0 }
  const k = grams / 100
  return {
    grams,
    protein: ing.protein_g_per_100g * k,
    kcal: (4 * (ing.protein_g_per_100g + ing.carbs_g_per_100g) + 9 * ing.fat_g_per_100g) * k,
    iron: ing.iron_mg_per_100g * k,
    zinc: ing.zinc_mg_per_100g * k,
    fibre: ing.fiber_g_per_100g * k,
  }
}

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
  expert = false,
  institution = false,
  onNavigate,
  baselines = [],
  initialPlan,
  onPlanChange,
  printHeader,
  aboveNav = false,
}: {
  lang: Lang
  ingredients: Ingredient[]
  view: PlannerView
  storageKey: string
  expert?: boolean
  /** Canteen / school scale: head-counts per group, purchase order, impact. */
  institution?: boolean
  onNavigate?: (view: 'plan' | 'shopping') => void
  /** Animal foods (eggs, fish) used for optional extras. */
  baselines?: Ingredient[]
  /** Start from this plan instead of the browser's saved one (e.g. a nutritionist's client). */
  initialPlan?: Plan
  onPlanChange?: (p: Plan) => void
  /** Shown at the top of printouts, e.g. "Prepared by …". */
  printHeader?: string
  /** The page has a phone bottom navigation bar: keep the running total above it. */
  aboveNav?: boolean
}) {
  const [plan, setPlan] = useState<Plan>(() => {
    const p = initialPlan ? { ...DEFAULT_PLAN, ...initialPlan } : loadPlan(storageKey)
    return institution && !p.counts ? { ...p, counts: { adult: 300 }, days: 26, mealsPerDay: 1, budget: 100000 } : p
  })
  const [meta, setMeta] = useState<PriceMeta | null>(null)
  const [crowd, setCrowd] = useState<Record<string, { median: number; reports: number }>>({})
  const [share, setShare] = useState<{ url: string; qr: string } | null>(null)
  const [recipes, setRecipes] = useState<Recipe[] | null>(null)
  const [busy, setBusy] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [openRow, setOpenRow] = useState<string | null>(null)
  const reqId = useRef(0)
  const initial = useRef(plan)
  const hadPlan = useRef(storageKey === CONSUMER_KEY && stored(CONSUMER_KEY) !== null)
  const [ownPlan, setOwnPlan] = useState<string | null>(() => (storageKey === CONSUMER_KEY ? stored(OWN_PLAN_KEY) : null))
  const closeShared = (restore: boolean) => {
    if (restore && ownPlan) setPlan({ ...DEFAULT_PLAN, ...(JSON.parse(ownPlan) as Partial<Plan>) })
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
          setPlan({ ...DEFAULT_PLAN, ...(r.data as Partial<Plan>) })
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
  const servingsPerDay = people * plan.mealsPerDay
  const meals = servingsPerDay * plan.days
  const protein = proteinPerMeal(plan)
  /** Kidney disease: the protein figure is a ceiling, so nothing here may suggest eating more. */
  const limited = plan.condition === 'kidney'

  useEffect(() => {
    try {
      localStorage.setItem(storageKey, JSON.stringify(plan))
    } catch {
      /* storage unavailable */
    }
    onPlanChange?.(plan)
    const id = ++reqId.current
    setBusy(true)
    const timer = setTimeout(async () => {
      try {
        const r = await fetchRecipes(plan, protein)
        if (id !== reqId.current) return
        setRecipes(r)
        setError(null)
      } catch (e) {
        if (id === reqId.current) setError(e instanceof Error ? e.message : String(e))
      } finally {
        if (id === reqId.current) setBusy(false)
      }
    }, 350)
    return () => clearTimeout(timer)
    // The plan fully determines the request; protein is derived from it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [plan, storageKey])

  const ingById = useMemo(
    () => Object.fromEntries([...ingredients, ...baselines].map((i) => [i.id, i])),
    [ingredients, baselines]
  )
  const nameOf = (id: string) =>
    id === 'veg' ? tr('Seasonal vegetables', 'মৌসুমি সবজি') : foodName(id, lang, ingById[id]?.name ?? id)
  const priceOf = (id: string) => priceFor(plan, ingById, id)
  const fmtQty = (g: number) => (g >= 1000 ? `${n0(g / 1000, 2)} ${tr('kg', 'কেজি')}` : `${n0(g)} ${tr('g', 'গ্রাম')}`)

  const list = recipes ?? []
  // Rice and vegetables with every meal, and eggs / fish per person per week.
  const riceG = plan.fullMeal ? (plan.condition === 'diabetes' ? SIDE_RICE_G / 2 : SIDE_RICE_G) : 0
  const vegG = plan.fullMeal ? SIDE_VEG_G : 0
  const sideFoods = sideFoodsPerDay(plan)
  const fixedPerDay = sideFoods.reduce((s, [id, g]) => s + (g / 1000) * priceOf(id), 0)
  const picks = useMemo(
    () => schedule(list, plan.days, servingsPerDay, plan.budget - fixedPerDay * plan.days),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [recipes, plan.days, servingsPerDay, plan.budget, fixedPerDay]
  )
  // Shopping list: every food over all days (protein dishes + sides + extras).
  const shoppingRows = useMemo(() => {
    const acc: Record<string, { grams: number; cost: number; verified: boolean }> = {}
    const add = (id: string, grams: number, cost: number, verified: boolean) => {
      if (grams <= 0) return
      const a = (acc[id] ??= { grams: 0, cost: 0, verified: true })
      a.grams += grams
      a.cost += cost
      a.verified &&= verified
    }
    picks.forEach((p) => {
      const r = list[p]
      if (!r) return
      for (const it of r.score.items) add(it.id, it.grams * servingsPerDay, it.cost_bdt * servingsPerDay, it.verified)
    })
    if (list.length)
      for (const [id, g] of sideFoods) {
        const grams = g * plan.days
        add(id, grams, (grams / 1000) * priceOf(id), id === 'veg' ? false : ingById[id]?.verified ?? false)
      }
    return Object.entries(acc).sort((a, b) => b[1].grams - a[1].grams)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [picks, recipes, servingsPerDay, fixedPerDay, plan.days, plan.myPrices, plan.priceTier])
  const planCost = list.length
    ? shoppingRows.filter(([id]) => !plan.pantry.includes(id)).reduce((s, [, v]) => s + v.cost, 0)
    : 0
  const left = plan.budget - planCost
  const enough = list.length > 0 && left >= -0.5
  const spentPct = plan.budget > 0 ? (planCost / plan.budget) * 100 : 100
  // Food already at home costs nothing more.
  const cheapestDay = list.length
    ? list[0].score.items.filter((i) => !plan.pantry.includes(i.id)).reduce((s, i) => s + i.cost_bdt * servingsPerDay, 0) +
      sideFoods.filter(([id]) => !plan.pantry.includes(id)).reduce((s, [id, g]) => s + (g / 1000) * priceOf(id), 0)
    : 0
  const affordableDays = cheapestDay > 0 ? Math.floor(plan.budget / cheapestDay) : 0
  const used = Array.from(new Set(picks)).filter((p) => p < list.length)

  const shopping = shoppingRows
  // Printed rows add up exactly to the printed total.
  const toBuy = shopping.filter(([id]) => !plan.pantry.includes(id))
  const rounded = roundToTotal(toBuy.map(([, v]) => v.cost))
  const rowCost = Object.fromEntries(toBuy.map(([id], i) => [id, rounded[i]]))
  const totalGrams = shopping.filter(([id]) => !plan.pantry.includes(id)).reduce((s, [, v]) => s + v.grams, 0)

  const showPlan = view !== 'shopping'
  const showShopping = view !== 'plan'
  const loadingFirst = busy && !recipes

  const sharePlan = async () => {
    try {
      const { id } = await community.savePlan(plan, institution ? 'canteen' : expert ? 'client' : 'household')
      const url = `${window.location.origin}/?plan=${id}`
      const qr = await QRCode.toDataURL(url, { margin: 1, width: 200 })
      setShare({ url, qr })
      navigator.clipboard?.writeText(url).catch(() => undefined)
    } catch {
      setError(tr('Could not save the plan for sharing.', 'শেয়ারের জন্য পরিকল্পনা সংরক্ষণ করা যায়নি।'))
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

  const qtyLabel = (id: string, grams: number) =>
    id === 'egg_farm' ? tr(`${n0(Math.ceil(grams / EGG_G))} eggs`, `${n0(Math.ceil(grams / EGG_G))}টি ডিম`) : fmtQty(grams)

  const readAloud = () => {
    if (!('speechSynthesis' in window)) return
    const items = shopping
      .filter(([id]) => !plan.pantry.includes(id))
      .map(([id, v]) => `${nameOf(id)}, ${qtyLabel(id, v.grams)}`)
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
        subtitle={expert && !plan.counts ? tr('Add each person with their weight for an exact need.', 'সঠিক হিসাবের জন্য প্রত্যেকের ওজন দিন।') : undefined}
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
        <ProteinAdvisor lang={lang} members={plan.members} onChange={(members) => update({ members })} expert={expert} condition={plan.condition} sharePct={limited ? undefined : planSharePct(plan)} />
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
                ? tr('Adds rice and seasonal vegetables to every meal.', 'প্রতি বেলায় ভাত ও মৌসুমি সবজি যোগ হবে।')
                : tr('Only the protein dish; you add your own rice and vegetables.', 'শুধু প্রোটিনের পদ; ভাত-সবজি আপনি যোগ করবেন।')}
            </p>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <FieldLabel>{tr('Eggs a week, each', 'জনপ্রতি সপ্তাহে ডিম')}</FieldLabel>
              <Segmented
                value={String(plan.eggsPerWeek)}
                options={[0, 2, 4, 7].map((v) => [String(v), n0(v)] as const)}
                onChange={(v) => update({ eggsPerWeek: Number(v) })}
              />
            </div>
            <div>
              <FieldLabel>{tr('Fish a week, each', 'জনপ্রতি সপ্তাহে মাছ')}</FieldLabel>
              <Segmented
                value={String(plan.fishPerWeek)}
                options={[0, 1, 2, 3].map((v) => [String(v), n0(v)] as const)}
                onChange={(v) => update({ fishPerWeek: Number(v) })}
              />
            </div>
          </div>
          {expert && (
            <div>
              <FieldLabel>{tr("Client's health condition (first person)", 'ক্লায়েন্টের স্বাস্থ্য অবস্থা (প্রথম ব্যক্তি)')}</FieldLabel>
              <select
                value={plan.condition}
                onChange={(e) => update({ condition: e.target.value as Plan['condition'] })}
                className="h-10 w-full rounded-xl border border-line-strong bg-canvas px-2 text-sm text-ink"
              >
                {CONDITIONS.map((c) => (
                  <option key={c.id} value={c.id}>
                    {tr(c.en, c.bn)}
                  </option>
                ))}
              </select>
              {plan.condition !== 'none' && (
                <p className="mt-1 text-xs text-ink-3">
                  {tr(CONDITIONS.find((c) => c.id === plan.condition)!.note_en, CONDITIONS.find((c) => c.id === plan.condition)!.note_bn)}
                </p>
              )}
            </div>
          )}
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
              {ALLERGEN_OPTIONS.map((a) => {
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
                  `${tk(planCost)} for ${n0(plan.days)} days · ${tk(Math.max(0, left))} left over`,
                  `${n0(plan.days)} দিনে ${tk(planCost)} · ${tk(Math.max(0, left))} বাকি`
                )
              : tr(
                  `The cheapest healthy plan costs ${tk(planCost)} — ${tk(-left)} more than you have.`,
                  `সবচেয়ে সস্তা স্বাস্থ্যকর পরিকল্পনায় ${tk(planCost)} — আপনার চেয়ে ${tk(-left)} বেশি।`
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
            : tr('One main dish a day — every one is a complete protein.', 'দিনে একটি প্রধান পদ — প্রতিটিতে সম্পূর্ণ প্রোটিন।')
        }
      />
      <ol className="grid grid-cols-2 gap-2 xl:grid-cols-4">
        {picks.slice(0, 7).map((p, d) => {
          const r = list[p]
          if (!r) return null
          return (
            <li key={d} className="rounded-xl border border-line bg-canvas p-3">
              <div className="text-xs font-medium text-ink-3">{tr(`Day ${n0(d + 1)}`, `দিন ${n0(d + 1)}`)}</div>
              <div className="mt-0.5 font-semibold text-ink">{dishName(r, lang)}</div>
              <div className="mt-1 flex items-center justify-between text-xs text-ink-3">
                <span className="tabular-nums">
                  {tk(r.score.cost_bdt * servingsPerDay)} {people > 1 && tr('for all', 'সবার')} · {n0(r.score.total_protein_g * plan.mealsPerDay)} {tr('g', 'গ্রা')}{' '}
                  {people > 1 ? tr('protein each', 'প্রোটিন জনপ্রতি') : tr('protein', 'প্রোটিন')}
                </span>
                {r.score.is_complete_protein && <CheckCircle2 className="h-3.5 w-3.5 text-brand" aria-label="complete protein" />}
              </div>
            </li>
          )
        })}
      </ol>
    </Card>
  )

  // Average nutrients of one standard portion across the days actually planned.
  const avgMeal: Nutrients | null = useMemo(() => {
    const ns = picks.map((p) => list[p]).filter(Boolean).map((r) => mealNutrients(r.score))
    if (!ns.length) return null
    const sum = ns.reduce((a, b) => ({
      grams: a.grams + b.grams,
      protein: a.protein + b.protein,
      kcal: a.kcal + b.kcal,
      iron: a.iron + b.iron,
      zinc: a.zinc + b.zinc,
      fibre: a.fibre + b.fibre,
    }))
    const dish = scaleNutrients(sum, 1 / ns.length)
    // Add the rice and vegetables served with each portion.
    const add = (n: Nutrients, b: Partial<Nutrients>): Nutrients => ({
      grams: n.grams + (b.grams ?? 0),
      protein: n.protein + (b.protein ?? 0),
      kcal: n.kcal + (b.kcal ?? 0),
      iron: n.iron + (b.iron ?? 0),
      zinc: n.zinc + (b.zinc ?? 0),
      fibre: n.fibre + (b.fibre ?? 0),
    })
    return add(add(dish, perGrams(ingById.white_rice, riceG)), {
      grams: vegG,
      protein: (VEG.protein * vegG) / 100,
      kcal: ((4 * (VEG.protein + VEG.carbs) + 9 * VEG.fat) * vegG) / 100,
      iron: (VEG.iron * vegG) / 100,
      zinc: (VEG.zinc * vegG) / 100,
      fibre: (VEG.fibre * vegG) / 100,
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [picks, recipes, riceG, vegG, ingById])
  // Eggs and fish per person per day.
  const extrasDay: Nutrients = (() => {
    const e = perGrams(ingById.egg_farm, (plan.eggsPerWeek * EGG_G) / 7)
    const f = perGrams(ingById.fish_pangas_rohu, (plan.fishPerWeek * FISH_G) / 7)
    return {
      grams: e.grams + f.grams,
      protein: e.protein + f.protein,
      kcal: e.kcal + f.kcal,
      iron: e.iron + f.iron,
      zinc: e.zinc + f.zinc,
      fibre: e.fibre + f.fibre,
    }
  })()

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
  const peopleCard = avgMeal && (
    <Card>
      <CardHeader
        icon={HeartPulse}
        title={tr('What each person gets', 'প্রত্যেকে কী পাবেন')}
        subtitle={tr(
          `Per day from this plan (${n0(plan.mealsPerDay)} meals), as a share of their daily need`,
          `এই পরিকল্পনা থেকে দিনে (${n0(plan.mealsPerDay)} বেলা), দৈনিক চাহিদার কত ভাগ`
        )}
      />
      <ul className="grid gap-x-8 gap-y-5 md:grid-cols-2">
        {profiles.map(({ m, i, label, count }) => {
          const cond = conditionFor(members, m, plan.condition)
          const f = portionFactor(m, members, plan.condition)
          const meal = scaleNutrients(avgMeal, f)
          const dayRaw = scaleNutrients(meal, plan.mealsPerDay)
          const day = {
            ...dayRaw,
            protein: dayRaw.protein + extrasDay.protein,
            kcal: dayRaw.kcal + extrasDay.kcal,
            iron: dayRaw.iron + extrasDay.iron,
            zinc: dayRaw.zinc + extrasDay.zinc,
            fibre: dayRaw.fibre + extrasDay.fibre,
          }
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
                    `${n0(meal.grams)} g dry · ${n0(meal.protein, 1)} g protein per meal`,
                    `প্রতি বেলায় শুকনো ${n0(meal.grams)} গ্রা · প্রোটিন ${n0(meal.protein, 1)} গ্রা`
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
                <div className={cx('grid gap-x-4 gap-y-2', expert ? 'grid-cols-2' : 'grid-cols-2')}>
                  <Meter
                    compact
                    label={tr('Iron', 'আয়রন')}
                    value={expert ? `${n0(day.iron, 1)} mg · ${n0(pctOf(day.iron, needs.iron))}%` : `${n0(pctOf(day.iron, needs.iron))}%`}
                    pct={pctOf(day.iron, needs.iron)}
                    good={40}
                  />
                  <Meter
                    compact
                    label={tr('Energy', 'শক্তি')}
                    value={expert ? `${n0(day.kcal)} kcal · ${n0(pctOf(day.kcal, needs.kcal))}%` : `${n0(pctOf(day.kcal, needs.kcal))}%`}
                    pct={pctOf(day.kcal, needs.kcal)}
                    good={0}
                  />
                  {expert && (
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
          `${limited ? '' : `The planned dishes give about ${planSharePct(plan)}% of the protein needed; rice, vegetables, fruit and milk add more. `}Energy mostly comes from rice and oil, so a low energy % here is expected. Needs are approximate reference values, not medical advice.`,
          `${limited ? '' : `পরিকল্পনার পদগুলো প্রয়োজনীয় প্রোটিনের প্রায় ${n0(planSharePct(plan))}% দেয়; ভাত, সবজি, ফল ও দুধ থেকে আরও আসে। `}শক্তি মূলত ভাত ও তেল থেকে আসে, তাই এখানে শক্তির % কম হওয়াই স্বাভাবিক। চাহিদাগুলো আনুমানিক — চিকিৎসা পরামর্শ নয়।`
        )}
      </p>
    </Card>
  )

  // Canteen / school impact compared with serving chicken for the same protein.
  const chickenCost = picks.reduce((s2, p) => s2 + (list[p]?.chicken?.cost ?? 0) * servingsPerDay, 0)
  const dishCo2 = picks.reduce((s2, p) => s2 + (list[p]?.score.co2e_g ?? 0) * servingsPerDay, 0)
  const chickenCo2 = picks.reduce((s2, p) => s2 + (list[p]?.chicken?.co2 ?? 0) * servingsPerDay, 0)
  const dishCost = picks.reduce((s2, p) => s2 + (list[p]?.score.cost_bdt ?? 0) * servingsPerDay, 0)
  const proteinKg = picks.reduce((s2, p) => s2 + (list[p]?.score.total_protein_g ?? 0) * servingsPerDay, 0) / 1000
  const impactCard = institution && list.length > 0 && (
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
        {used.map((p) => {
          const r = list[p]
          const steps = r.score.items
            .map((i) => FOOD_INFO[i.id])
            .filter((f) => f?.prep_en)
            .map((f) => tr(f!.prep_en!, f!.prep_bn!))
          steps.push(
            r.score.items.some((i) => i.id === 'wheat_atta')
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
            <div key={p}>
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <h4 className="font-semibold text-ink">{dishName(r, lang)}</h4>
                <span className="text-xs text-ink-3">
                  {r.score.items.map((i) => `${nameOf(i.id)} ${fmtQty(i.grams)}`).join(' · ')}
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
              <ol className="mt-2 space-y-2">
                {steps.map((s, i) => (
                  <li key={i} className="flex gap-3">
                    <NumberBadge n={i + 1} lang={lang} tone="soft" />
                    <span className="text-sm leading-6 text-ink-2">{s}</span>
                  </li>
                ))}
              </ol>
            </div>
          )
        })}
      </div>
    </Card>
  )

  const priceBox = (id: string) => (
    <span className="inline-flex items-center gap-1 text-ink-3">
      ৳
      <NumberInput
        min={1}
        max={100000}
        aria-label={tr(`Price per kg of ${nameOf(id)}`, `${nameOf(id)}-এর কেজিপ্রতি দাম`)}
        value={priceOf(id)}
        onChange={(p) => {
          // An empty box goes back to the listed price.
          const { [id]: _old, ...rest } = plan.myPrices
          update({ myPrices: p === undefined ? rest : { ...rest, [id]: p } })
        }}
        className={cx(
          'no-spin w-16 rounded-lg border px-2 py-1 text-right text-sm text-ink tabular-nums outline-none focus:border-brand',
          plan.myPrices[id] ? 'border-brand bg-brand-soft' : 'border-line-strong bg-canvas'
        )}
      />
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
                {institution ? tr('Supplier price / kg', 'সরবরাহকারীর দাম / কেজি') : tr('Price / kg', 'দাম / কেজি')}
              </th>
              <th className={cx(table.th, 'hidden text-right sm:table-cell')}>{tr('Cost', 'খরচ')}</th>
            </tr>
          </thead>
          <tbody className={table.body}>
            {shopping.map(([id, v]) => {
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
                        {info?.emoji ?? (id === 'veg' ? '🥬' : '')}
                      </span>
                      <span className="min-w-0">
                        <span className={cx('block text-sm font-medium text-ink', have && 'line-through')}>{nameOf(id)}</span>
                        <span className="no-print block text-xs text-ink-3 tabular-nums sm:hidden">
                          {tk(priceOf(id))}/{tr('kg', 'কেজি')}
                        </span>
                      </span>
                      <ChevronDown className={cx('no-print h-4 w-4 shrink-0 text-ink-3 transition', open && 'rotate-180')} />
                    </button>
                  </td>
                  <td className={cx(table.td, 'text-right text-sm font-semibold whitespace-nowrap tabular-nums')}>
                    {qtyLabel(id, v.grams)}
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
                        {tr('Your price per kg', 'আপনার কেজিপ্রতি দাম')} {priceBox(id)}
                      </div>
                      {info && (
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
                            `Others paid about ${tk(crowd[id].median)}/kg recently (${n0(crowd[id].reports)} reports).`,
                            `সম্প্রতি অন্যরা প্রায় ${tk(crowd[id].median)}/কেজি দিয়েছেন (${n0(crowd[id].reports)}টি তথ্য)।`
                          )}
                        </p>
                      )}
                      {id !== 'veg' && (
                        <form
                          className="mt-3 flex flex-wrap items-center gap-2 text-xs text-ink-2"
                          onSubmit={(e) => {
                            e.preventDefault()
                            const v = parseFloat(new FormData(e.currentTarget).get('price') as string)
                            reportPrice(id, v)
                          }}
                        >
                          {reported[id] ? (
                            <span className="text-brand">
                              {tr(`Thanks — you reported ${tk(reported[id])}/kg.`, `ধন্যবাদ — আপনি ${tk(reported[id])}/কেজি জানিয়েছেন।`)}
                            </span>
                          ) : (
                            <>
                              <span>{tr('What did you pay per kg?', 'কেজিপ্রতি কত দিয়েছেন?')}</span>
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
                      {ingredients.some((i) => i.id === id) && (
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
                {fmtQty(totalGrams)}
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
    new Set(used.flatMap((p) => (list[p]?.score.allergens_present ?? []).filter((a) => a && a !== 'none')))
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
      {!busy && recipes && recipes.length === 0 && (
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
    ) : list.length ? (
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
              {allergensIn.map((a) => ALLERGEN_OPTIONS.find((x) => x.id === a)?.[lang] ?? a).join(', ')}
            </Badge>
          </p>
        )}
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
          <button type="button" onClick={printPlan} className={btn.secondary} disabled={!list.length}>
            <Printer className="h-3.5 w-3.5" />
            {tr('Print list', 'তালিকা প্রিন্ট')}
          </button>
        </div>
        {status}
        <div className="print-area">
          {printHeader && (
          <div className="mb-4 hidden border-b border-line pb-2 text-sm text-ink-2 print:block">
            {printHeader} · {new Date().toLocaleDateString(lang === 'bn' ? 'bn-BD' : 'en-GB')}
          </div>
        )}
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
        {expert && (
          <div className="no-print flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm text-ink-2">
              {tr(
                `Daily need ${n0(householdNeed(members, plan.condition))} g · plan gives ${n0(protein)} g per person per meal`,
                `দৈনিক চাহিদা ${n0(householdNeed(members, plan.condition))} গ্রাম · জনপ্রতি এক বেলায় ${n0(protein)} গ্রাম`
              )}
            </p>
            <button type="button" onClick={printPlan} className={btn.secondary} disabled={!list.length}>
              <Printer className="h-3.5 w-3.5" />
              {tr('Export plan', 'পরিকল্পনা এক্সপোর্ট')}
            </button>
          </div>
        )}
        {status}
        <div className="print-area">
          {printHeader && (
          <div className="mb-4 hidden border-b border-line pb-2 text-sm text-ink-2 print:block">
            {printHeader} · {new Date().toLocaleDateString(lang === 'bn' ? 'bn-BD' : 'en-GB')}
          </div>
        )}
          {results}
        </div>
      </div>
      {/* Mobile: total always in reach */}
      {list.length > 0 && (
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
