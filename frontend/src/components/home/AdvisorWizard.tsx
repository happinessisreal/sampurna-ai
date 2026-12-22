import { useEffect, useMemo, useState, type ReactNode } from 'react'
import {
  ArrowLeft,
  ArrowRight,
  CalendarDays,
  CheckCircle2,
  CircleCheck,
  GraduationCap,
  MessageCircleQuestion,
  Pencil,
  ShoppingBasket,
  Soup,
  TriangleAlert,
  Users,
  X,
} from 'lucide-react'
import { pilot } from '../../api'
import { num, plural, taka } from '../../fmt'
import { foodName } from '../../foods'
import { ALLERGEN_OPTIONS } from '../../i18n'
import type { Ingredient, Lang, Section } from '../../types'
import { ProteinAdvisor } from '../consumer/ProteinAdvisor'
import {
  CONSUMER_KEY,
  DEFAULT_PLAN,
  KINDS,
  MAX_KG,
  MIN_KG,
  householdNeed,
  loadAdvisor,
  loadPlan,
  memberLabel,
  memberNeed,
  periodBn,
  periodEn,
  planSharePct,
  proteinPerMeal,
  savePlanAndAdvisor,
  toWeek,
  type AdvisorState,
  type MemberKind,
  type Plan,
} from '../consumer/household'
import { dishName, cheapestPlanCost, fetchRecipes, type Recipe } from '../consumer/planMath'
import { Badge, Card, Chip, NumberInput, Segmented, Skeleton, btn, cx } from '../ui'

const STEPS = 4
const FAMILY_BUDGETS = [500, 800, 1000, 1500, 2000, 3000]
const SELF_BUDGETS = [300, 500, 700, 1000]
const SELF_KINDS: MemberKind[] = ['adult', 'teen', 'older', 'pregnant']
const EASE_KEY = 'sampurna.ease.sent'
const DRAFT_KEY = 'sampurna.advisor.draft'

/** Answers given so far in this tab, so a reload does not lose them. */
interface Draft {
  step: number
  who: AdvisorState['who']
  plan: Plan
}
function loadDraft(): Draft | null {
  try {
    const d = JSON.parse(sessionStorage.getItem(DRAFT_KEY) ?? 'null') as Draft | null
    return d && d.step > 0 && d.step < STEPS && d.plan?.members?.length ? { ...d, plan: { ...DEFAULT_PLAN, ...d.plan } } : null
  } catch {
    return null
  }
}

/**
 * The Protein Advisor: four short questions, one per screen (like the e-Return
 * wizard), then a receipt-style answer (like a bKash confirmation) with the
 * family's daily protein need, the cheapest complete-protein dish and a money check.
 */
export function AdvisorWizard({
  lang,
  ingredients,
  baselines,
  onNavigate,
}: {
  lang: Lang
  ingredients: Ingredient[]
  baselines: Ingredient[]
  onNavigate: (s: Section) => void
}) {
  const tr = (en: string, bn: string) => (lang === 'bn' ? bn : en)
  const n0 = (v: number, d = 0) => num(v, lang, d)
  const tk = (v: number, d = 0) => taka(v, lang, d)

  const [draft] = useState(loadDraft)
  const [advisor, setAdvisor] = useState<AdvisorState>(() => (draft ? { ...loadAdvisor(), who: draft.who } : loadAdvisor()))
  const [step, setStep] = useState(() => draft?.step ?? (loadAdvisor().done ? STEPS : 0))
  const [plan, setPlan] = useState<Plan>(() => {
    const p = draft?.plan ?? loadPlan(CONSUMER_KEY)
    return step < STEPS ? toWeek(p) : p
  })
  const update = (patch: Partial<Plan>) => setPlan((p) => ({ ...toWeek(p), ...patch }))

  useEffect(() => {
    try {
      if (step > 0 && step < STEPS) sessionStorage.setItem(DRAFT_KEY, JSON.stringify({ step, who: advisor.who, plan }))
      else sessionStorage.removeItem(DRAFT_KEY)
    } catch {
      /* storage unavailable */
    }
  }, [step, advisor.who, plan])

  const need = householdNeed(plan.members)
  const people = plan.members.length

  const chooseWho = (who: AdvisorState['who']) => {
    if (who !== advisor.who || !advisor.done) {
      if (who === 'self' && plan.members.length !== 1) update({ members: [{ kind: 'adult' }], budget: 500 })
      // One child planned as a family does not turn into "just me".
      else if (who === 'self' && !SELF_KINDS.includes(plan.members[0].kind)) update({ members: [{ kind: 'adult' }] })
      if (who === 'family' && plan.members.length === 1) update({ members: DEFAULT_PLAN.members, budget: 1000 })
    }
    setAdvisor((a) => ({ ...a, who }))
    setStep(1)
  }

  const finish = () => {
    const done = { ...advisor, done: true }
    setAdvisor(done)
    savePlanAndAdvisor(plan, done)
    setStep(STEPS)
  }

  const question = (title: string, sub?: string) => (
    <div className="mb-5">
      <h2 className="text-xl font-bold tracking-tight text-ink sm:text-2xl">{title}</h2>
      {sub && <p className="mt-1 text-sm text-ink-2">{sub}</p>}
    </div>
  )

  const nav = (next: ReactNode) => (
    <div className="mt-8 flex items-center justify-between gap-3">
      <button type="button" className={cx(btn.secondary, 'h-12 px-4 text-sm')} onClick={() => setStep((s) => Math.max(0, s - 1))}>
        <ArrowLeft className="h-4 w-4" />
        {tr('Back', 'পেছনে')}
      </button>
      {next}
    </div>
  )
  const nextBtn = (label = tr('Next', 'পরের ধাপ'), onClick = () => setStep((s) => s + 1)) => (
    <button type="button" className={cx(btn.primary, 'h-12 min-w-36 px-6 text-base')} onClick={onClick}>
      {label}
      <ArrowRight className="h-4 w-4" />
    </button>
  )

  if (step >= STEPS)
    return (
      <AdvisorResult
        lang={lang}
        plan={plan}
        advisor={advisor}
        ingredients={ingredients}
        baselines={baselines}
        onEdit={(s) => {
          setPlan(toWeek)
          setStep(s)
        }}
        onUpdate={(p) => {
          const next = { ...plan, ...p }
          setPlan(next)
          savePlanAndAdvisor(next, advisor)
        }}
        onNavigate={onNavigate}
      />
    )

  return (
    <div className="mx-auto max-w-2xl">
      {/* Progress: ধাপ ২ / ৪ */}
      <div className="mb-6" aria-live="polite">
        <div className="mb-2 flex items-center justify-between text-xs font-medium text-ink-3">
          <span>{tr(`Step ${step + 1} of ${STEPS}`, `ধাপ ${n0(step + 1)} / ${n0(STEPS)}`)}</span>
          <span className="tabular-nums">
            {tr('Daily protein need', 'দৈনিক প্রোটিন চাহিদা')}: <strong className="text-brand">{n0(need)} {tr('g', 'গ্রাম')}</strong>
          </span>
        </div>
        <div className="grid grid-cols-4 gap-1.5" role="progressbar" aria-valuemin={1} aria-valuemax={STEPS} aria-valuenow={step + 1}>
          {Array.from({ length: STEPS }, (_, i) => (
            <span key={i} className={cx('h-1.5 rounded-full', i <= step ? 'bg-brand-solid' : 'bg-muted')} />
          ))}
        </div>
      </div>

      <Card className="sm:p-8">
        {step === 0 && (
          <>
            {question(tr('Who is this plan for?', 'পরিকল্পনাটি কার জন্য?'), tr('Tap one to continue.', 'একটিতে চাপ দিন।'))}
            <div className="grid gap-3 sm:grid-cols-2">
              <ChoiceCard
                icon={<Users className="h-6 w-6" />}
                title={tr('My family', 'আমার পরিবার')}
                sub={tr('Everyone at home', 'বাড়ির সবার জন্য')}
                selected={advisor.done && advisor.who === 'family'}
                onClick={() => chooseWho('family')}
              />
              <ChoiceCard
                icon={<GraduationCap className="h-6 w-6" />}
                title={tr('Just me', 'শুধু আমি')}
                sub={tr('Students, mess or hostel, living alone', 'ছাত্র-ছাত্রী, মেস বা হোস্টেল, একা থাকেন')}
                selected={advisor.done && advisor.who === 'self'}
                onClick={() => chooseWho('self')}
              />
            </div>
          </>
        )}

        {step === 1 && (
          <>
            {advisor.who === 'family' ? (
              <>
                {question(tr('Who eats at home?', 'বাড়িতে কারা খান?'), tr('Use + and − for each group.', 'প্রতিটি দলের জন্য + আর − চাপুন।'))}
                <ProteinAdvisor lang={lang} members={plan.members} onChange={(members) => update({ members })} sharePct={planSharePct(plan)} />
              </>
            ) : (
              <>
                {question(tr('Which of these are you?', 'আপনি কোনটি?'))}
                <div className="grid gap-2 sm:grid-cols-2">
                  {SELF_KINDS.map((k) => {
                    const info = KINDS.find((x) => x.kind === k)!
                    const on = plan.members[0]?.kind === k
                    return (
                      <button
                        key={k}
                        type="button"
                        aria-pressed={on}
                        onClick={() => update({ members: [{ ...plan.members[0], kind: k }] })}
                        className={cx(
                          'flex min-h-14 items-center justify-between gap-3 rounded-xl border px-4 py-3 text-left transition',
                          on ? 'border-brand bg-brand-soft' : 'border-line-strong bg-surface hover:border-brand'
                        )}
                      >
                        <span>
                          <span className="block font-semibold text-ink">{k === 'adult' ? tr('Adult', 'প্রাপ্তবয়স্ক') : tr(info.en, info.bn)}</span>
                          <span className="block text-xs text-ink-3">{tr(info.note_en, info.note_bn)}</span>
                        </span>
                        {on && <CheckCircle2 className="h-5 w-5 shrink-0 text-brand" />}
                      </button>
                    )
                  })}
                </div>
                <label className="mt-5 block">
                  <span className="mb-1.5 block text-sm font-medium text-ink-2">
                    {tr('Your weight, if you know it (for an exact figure)', 'ওজন জানলে লিখুন (সঠিক হিসাবের জন্য)')}
                  </span>
                  <span className="flex h-12 w-40 items-center rounded-xl border border-line-strong bg-canvas px-3 focus-within:border-brand">
                    <NumberInput
                      min={MIN_KG}
                      max={MAX_KG}
                      value={plan.members[0]?.kg}
                      placeholder="—"
                      onChange={(kg) => update({ members: [{ ...plan.members[0], kg }] })}
                      className="no-spin w-full bg-transparent text-lg font-semibold text-ink tabular-nums outline-none"
                    />
                    <span className="text-sm text-ink-3">{tr('kg', 'কেজি')}</span>
                  </span>
                  <span className="mt-1 block text-xs text-ink-3">
                    {tr(`Between ${MIN_KG} and ${MAX_KG} kg`, `${n0(MIN_KG)} থেকে ${n0(MAX_KG)} কেজির মধ্যে`)}
                  </span>
                </label>
                <p className="mt-4 rounded-xl bg-brand-soft px-4 py-3 text-sm text-ink-2">
                  {tr('You need about ', 'আপনার দিনে প্রায় ')}
                  <strong className="text-brand">
                    {n0(memberNeed(plan.members[0]))} {tr('g of protein a day', 'গ্রাম প্রোটিন')}
                  </strong>
                  {tr('.', ' লাগে।')}
                </p>
              </>
            )}
            {nav(nextBtn())}
          </>
        )}

        {step === 2 && (
          <>
            {question(
              tr('How much can you spend on food in a week?', 'এক সপ্তাহে খাবারে কত টাকা খরচ করতে পারবেন?'),
              tr('Tap an amount or type your own.', 'একটি অঙ্কে চাপ দিন বা নিজে লিখুন।')
            )}
            <div className="flex flex-wrap gap-2">
              {(advisor.who === 'self' ? SELF_BUDGETS : FAMILY_BUDGETS).map((b) => (
                <button
                  key={b}
                  type="button"
                  aria-pressed={plan.budget === b}
                  onClick={() => update({ budget: b })}
                  className={cx(
                    'h-12 min-w-20 rounded-xl border px-4 text-base font-semibold tabular-nums transition',
                    plan.budget === b ? 'border-brand bg-brand-soft text-brand' : 'border-line-strong bg-surface text-ink hover:border-brand'
                  )}
                >
                  {tk(b)}
                </button>
              ))}
            </div>
            <div className="mt-3 flex h-14 max-w-xs items-center rounded-xl border border-line-strong bg-canvas px-4 focus-within:border-brand focus-within:ring-2 focus-within:ring-brand/20">
              <span className="text-lg font-semibold text-ink-3">৳</span>
              <NumberInput
                aria-label={tr('Money for one week', 'এক সপ্তাহের টাকা')}
                min={0}
                max={10000000}
                step={50}
                value={plan.budget}
                onChange={(v) => update({ budget: v ?? 0 })}
                className="no-spin w-full bg-transparent px-2 text-xl font-semibold text-ink tabular-nums outline-none"
              />
            </div>
            <p className="mt-1.5 text-xs text-ink-3">
              {tr(
                `About ${tk(plan.budget / 7 / Math.max(1, people))} per person per day`,
                `জনপ্রতি দিনে প্রায় ${tk(plan.budget / 7 / Math.max(1, people))}`
              )}
            </p>

            <div className="mt-6 grid gap-5 sm:grid-cols-2">
              <div>
                <div className="mb-2 text-sm font-medium text-ink-2">{tr('Protein dishes a day', 'দিনে কয় বেলা প্রোটিনের পদ?')}</div>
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
              <div>
                <div className="mb-2 text-sm font-medium text-ink-2">
                  {tr('Do you buy from TCB (truck or family card)?', 'TCB ট্রাক বা ফ্যামিলি কার্ড থেকে কেনেন?')}
                </div>
                <Segmented
                  size="lg"
                  value={plan.priceTier}
                  options={[
                    ['open_market', tr('No', 'না')],
                    ['tcb_subsidized', tr('Yes', 'হ্যাঁ')],
                  ]}
                  onChange={(v) => update({ priceTier: v })}
                />
              </div>
            </div>
            {nav(nextBtn())}
          </>
        )}

        {step === 3 && (
          <>
            {question(tr('Anything to leave out or add?', 'কিছু বাদ দেবেন বা যোগ করবেন?'), tr('Skip this if nothing applies.', 'প্রযোজ্য না হলে সরাসরি এগিয়ে যান।'))}
            <div className="mb-2 text-sm font-medium text-ink-2">{tr('Allergies — tap to avoid', 'অ্যালার্জি — বাদ দিতে চাপুন')}</div>
            <div className="flex flex-wrap gap-2">
              {ALLERGEN_OPTIONS.map((a) => {
                const on = plan.avoidAllergens.includes(a.id)
                return (
                  <Chip
                    key={a.id}
                    active={on}
                    activeTone="danger"
                    onClick={() =>
                      update({ avoidAllergens: on ? plan.avoidAllergens.filter((x) => x !== a.id) : [...plan.avoidAllergens, a.id] })
                    }
                  >
                    {on && <X className="h-3 w-3" />}
                    {a[lang]}
                  </Chip>
                )
              })}
            </div>
            {plan.excludeIds.length > 0 && (
              <div className="mt-5">
                <div className="mb-2 text-sm font-medium text-ink-2">
                  {tr('Foods you skipped — tap to bring back', 'বাদ দেওয়া খাবার — ফেরাতে চাপুন')}
                </div>
                <div className="flex flex-wrap gap-2">
                  {plan.excludeIds.map((id) => (
                    <Chip key={id} onClick={() => update({ excludeIds: plan.excludeIds.filter((x) => x !== id) })}>
                      {foodName(id, lang, ingredients.find((i) => i.id === id)?.name ?? id)}
                      <X className="h-3 w-3" />
                    </Chip>
                  ))}
                </div>
              </div>
            )}
            <div className="mt-6 grid gap-5 sm:grid-cols-2">
              <div>
                <div className="mb-2 text-sm font-medium text-ink-2">{tr('Eggs a week, per person', 'জনপ্রতি সপ্তাহে কয়টি ডিম?')}</div>
                <Segmented
                  size="lg"
                  value={String(plan.eggsPerWeek)}
                  options={[0, 2, 4, 7].map((v) => [String(v), n0(v)] as const)}
                  onChange={(v) => update({ eggsPerWeek: Number(v) })}
                />
              </div>
              <div>
                <div className="mb-2 text-sm font-medium text-ink-2">{tr('Fish meals a week, per person', 'জনপ্রতি সপ্তাহে কয় বেলা মাছ?')}</div>
                <Segmented
                  size="lg"
                  value={String(plan.fishPerWeek)}
                  options={[0, 1, 2, 3].map((v) => [String(v), n0(v)] as const)}
                  onChange={(v) => update({ fishPerWeek: Number(v) })}
                />
              </div>
            </div>
            {nav(nextBtn(tr('See my advice', 'পরামর্শ দেখুন'), finish))}
          </>
        )}
      </Card>
    </div>
  )
}

function ChoiceCard({
  icon,
  title,
  sub,
  selected,
  onClick,
}: {
  icon: ReactNode
  title: string
  sub: string
  selected: boolean
  onClick: () => void
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={selected}
      className={cx(
        'flex min-h-28 items-center gap-4 rounded-2xl border p-5 text-left transition',
        selected ? 'border-brand bg-brand-soft' : 'border-line-strong bg-surface hover:border-brand hover:bg-brand-soft/40'
      )}
    >
      <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-brand-soft text-brand">{icon}</span>
      <span>
        <span className="block text-lg font-semibold text-ink">{title}</span>
        <span className="block text-sm text-ink-3">{sub}</span>
      </span>
    </button>
  )
}

/* ------------------------------------------------------------------ result */

function AdvisorResult({
  lang,
  plan,
  advisor,
  ingredients,
  baselines,
  onEdit,
  onUpdate,
  onNavigate,
}: {
  lang: Lang
  plan: Plan
  advisor: AdvisorState
  ingredients: Ingredient[]
  baselines: Ingredient[]
  onEdit: (step: number) => void
  onUpdate: (p: Partial<Plan>) => void
  onNavigate: (s: Section) => void
}) {
  const tr = (en: string, bn: string) => (lang === 'bn' ? bn : en)
  const n0 = (v: number, d = 0) => num(v, lang, d)
  const tk = (v: number, d = 0) => taka(v, lang, d)
  const [recipes, setRecipes] = useState<Recipe[] | null>(null)
  const [error, setError] = useState(false)
  const protein = proteinPerMeal(plan)

  useEffect(() => {
    let live = true
    setRecipes(null)
    fetchRecipes(plan, protein)
      .then((r) => live && (setRecipes(r), setError(false)))
      .catch(() => live && setError(true))
    return () => {
      live = false
    }
  }, [plan, protein])

  const ingById = useMemo(
    () => Object.fromEntries([...ingredients, ...baselines].map((i) => [i.id, i])),
    [ingredients, baselines]
  )
  const nameOf = (id: string) => foodName(id, lang, ingById[id]?.name ?? id)
  const need = householdNeed(plan.members)
  const people = plan.members.length
  const cost = recipes ? cheapestPlanCost(plan, recipes, ingById) : null
  const enough = cost ? cost.total <= plan.budget + 0.5 : false
  const best = recipes?.[0]
  // What the cost includes besides the protein dish.
  const sides = [
    plan.fullMeal && ['rice', 'ভাত'],
    plan.fullMeal && ['vegetables', 'সবজি'],
    plan.eggsPerWeek > 0 && ['eggs', 'ডিম'],
    plan.fishPerWeek > 0 && ['fish', 'মাছ'],
  ].filter((x): x is string[] => Boolean(x))
  const withEn = sides.length ? ` (with ${new Intl.ListFormat('en-GB').format(sides.map((s) => s[0]))})` : ''
  const withBn = sides.length ? ` (${sides.map((s) => s[1]).join(', ')}সহ)` : ''

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      {/* Receipt header */}
      <div className="rounded-2xl bg-brand-solid p-5 text-on-brand sm:p-6">
        <div className="flex items-start gap-3">
          <CircleCheck className="mt-0.5 h-7 w-7 shrink-0" />
          <div className="min-w-0 flex-1">
            <h2 className="text-xl font-bold sm:text-2xl">{tr('Your protein advice', 'আপনার প্রোটিন পরামর্শ')}</h2>
            <p className="mt-1 text-sm opacity-90">
              {advisor.who === 'self'
                ? tr('For you', 'আপনার জন্য')
                : tr(`${people} ${plural(people, 'person', 'people')}`, `${n0(people)} জন`)}{' '}
              · {tr(`${tk(plan.budget)} ${periodEn(plan.days)}`, `${periodBn(plan.days)} ${tk(plan.budget)}`)} ·{' '}
              {tr(`${plan.mealsPerDay} protein ${plural(plan.mealsPerDay, 'dish', 'dishes')} a day`, `দিনে ${n0(plan.mealsPerDay)} বেলা`)}
              {plan.priceTier === 'tcb_subsidized' && ' · TCB'}
            </p>
          </div>
          <button
            type="button"
            onClick={() => onEdit(0)}
            className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-white/15 px-3 py-1.5 text-xs font-semibold hover:bg-white/25"
          >
            <Pencil className="h-3.5 w-3.5" />
            {tr('Change answers', 'উত্তর বদলান')}
          </button>
        </div>
      </div>

      {/* 1. Need */}
      <Card>
        <div className="text-sm font-medium text-ink-3">
          {advisor.who === 'self' ? tr('Your daily protein need', 'আপনার দৈনিক প্রোটিন চাহিদা') : tr("Your family's daily protein need", 'পরিবারের দৈনিক প্রোটিন চাহিদা')}
        </div>
        <div className="mt-1 text-4xl font-bold tracking-tight text-ink tabular-nums">
          {n0(need)} <span className="text-xl font-semibold text-ink-2">{tr('g', 'গ্রাম')}</span>
        </div>
        {people > 1 && (
          <ul className="mt-4 grid gap-x-6 gap-y-1.5 text-sm sm:grid-cols-2">
            {plan.members.map((m, i) => (
              <li key={i} className="flex justify-between border-b border-line pb-1.5 text-ink-2">
                <span>{memberLabel(plan.members, i, lang)}</span>
                <span className="font-medium text-ink tabular-nums">
                  {n0(memberNeed(m))} {tr('g', 'গ্রাম')}
                </span>
              </li>
            ))}
          </ul>
        )}
        <p className="mt-4 text-sm text-ink-2">
          {tr(
            `Our plan gives about ${planSharePct(plan)}% of this from ${plan.mealsPerDay === 1 ? 'one dish' : `${plan.mealsPerDay} dishes`} a day — rice, vegetables and other food add more.`,
            `এর প্রায় ${n0(planSharePct(plan))}% আসবে দিনে ${n0(plan.mealsPerDay)} বেলার পদ থেকে — ভাত, সবজি ও অন্য খাবার থেকে আরও আসবে।`
          )}{' '}
          <button type="button" className={btn.link} onClick={() => onNavigate('trust')}>
            {tr('How is this worked out?', 'কীভাবে হিসাব করা হলো?')}
          </button>
        </p>
      </Card>

      {error && (
        <Card tone="warn">
          <p className="text-sm text-warn-ink">
            {tr('Could not reach the calculator. Check your internet and try again.', 'হিসাব সার্ভারে পৌঁছানো যায়নি। ইন্টারনেট দেখে আবার চেষ্টা করুন।')}
          </p>
        </Card>
      )}

      {plan.excludeIds.length > 0 && (
        <p className="px-1 text-sm text-ink-3">
          {tr('Left out because you skipped them: ', 'আপনি বাদ দিয়েছেন: ')}
          {plan.excludeIds.map(nameOf).join(', ')}.{' '}
          <button type="button" className={btn.link} onClick={() => onEdit(3)}>
            {tr('Change', 'বদলান')}
          </button>
        </p>
      )}

      {/* 2. Cheapest complete-protein dish */}
      {!recipes && !error ? (
        <Skeleton className="h-48" />
      ) : best ? (
        <Card>
          <div className="text-sm font-medium text-ink-3">{tr('Cheapest way to get complete protein', 'সবচেয়ে কম খরচে সম্পূর্ণ প্রোটিন')}</div>
          <div className="mt-1 flex flex-wrap items-baseline justify-between gap-2">
            <h3 className="text-2xl font-bold text-ink">{dishName(best, lang)}</h3>
            <div className="text-right">
              <div className="text-2xl font-bold text-brand tabular-nums">{tk(best.score.cost_bdt, 2)}</div>
              <div className="text-xs text-ink-3">{tr('per person, per dish', 'জনপ্রতি, প্রতি বেলা')}</div>
            </div>
          </div>
          <p className="mt-2 text-sm text-ink-2">
            {best.score.items.map((i) => `${nameOf(i.id)} ${n0(i.grams)} ${tr('g', 'গ্রাম')}`).join(' + ')}
            <span className="text-ink-3"> {tr('(dry weight)', '(শুকনো ওজন)')}</span>
          </p>
          <div className="mt-3 flex flex-wrap items-center gap-2 text-xs text-ink-3 tabular-nums">
            {best.score.is_complete_protein && <Badge>{tr('Complete protein', 'সম্পূর্ণ প্রোটিন')}</Badge>}
            <span>
              <strong className="text-ink">{n0(best.score.total_protein_g, 1)} {tr('g', 'গ্রা')}</strong> {tr('protein', 'প্রোটিন')}
            </span>
            <span>· {tr('iron', 'আয়রন')} {n0(best.score.iron_mg, 1)} mg</span>
            <span>· {tr('fibre', 'আঁশ')} {n0(best.score.fiber_g, 1)} {tr('g', 'গ্রা')}</span>
          </div>
          {best.chicken && best.chicken.cost > best.score.cost_bdt && (
            <p className="mt-3 rounded-xl bg-brand-soft px-4 py-2.5 text-sm text-ink-2">
              {tr(
                `The same protein from chicken costs ${tk(best.chicken.cost, 2)} — you save ${n0((1 - best.score.cost_bdt / best.chicken.cost) * 100)}%.`,
                `মুরগি থেকে একই প্রোটিনে লাগে ${tk(best.chicken.cost, 2)} — আপনি বাঁচাবেন ${n0((1 - best.score.cost_bdt / best.chicken.cost) * 100)}%।`
              )}
            </p>
          )}
          {recipes && recipes.length > 1 && (
            <div className="mt-4 border-t border-line pt-3">
              <div className="mb-1.5 text-xs font-medium text-ink-3">{tr('Other dishes for variety', 'বৈচিত্র্যের জন্য আরও পদ')}</div>
              <ul className="space-y-1 text-sm">
                {recipes.slice(1).map((r) => (
                  <li key={r.id} className="flex justify-between text-ink-2">
                    <span>{dishName(r, lang)}</span>
                    <span className="tabular-nums">{tk(r.score.cost_bdt, 2)}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </Card>
      ) : (
        recipes && (
          <Card tone="warn">
            <p className="flex items-start gap-3 text-sm text-warn-ink">
              <TriangleAlert className="mt-0.5 h-5 w-5 shrink-0" />
              {tr(
                'No complete-protein dish is possible with these allergies. Go back and remove one.',
                'এই অ্যালার্জিগুলো বাদ দিয়ে সম্পূর্ণ প্রোটিনের পদ সম্ভব নয়। পেছনে গিয়ে একটি সরান।'
              )}
            </p>
          </Card>
        )
      )}

      {/* 3. Money check */}
      {cost && (
        <Card>
          <div className={cx('flex items-start gap-3 rounded-xl p-4', enough ? 'bg-brand-soft' : 'bg-danger-soft')}>
            {enough ? (
              <CheckCircle2 className="mt-0.5 h-6 w-6 shrink-0 text-brand" />
            ) : (
              <TriangleAlert className="mt-0.5 h-6 w-6 shrink-0 text-danger" />
            )}
            <div>
              <div className={cx('text-lg font-semibold', enough ? 'text-brand' : 'text-danger-ink')}>
                {enough ? tr('Your budget is enough', 'আপনার বাজেটে হবে') : tr('Your budget is a little short', 'বাজেট একটু কম')}
              </div>
              <p className="mt-0.5 text-sm text-ink-2">
                {tr(
                  `Eating well costs at least ${tk(cost.total)} ${periodEn(plan.days)}${withEn}. You have ${tk(plan.budget)}.`,
                  `স্বাস্থ্যকর খাবারে ${periodBn(plan.days)} কমপক্ষে ${tk(cost.total)} লাগবে${withBn}। আপনার আছে ${tk(plan.budget)}।`
                )}{' '}
                {enough &&
                  plan.budget - cost.total > 1 &&
                  tr(`The ${tk(plan.budget - cost.total)} left adds variety.`, `বাকি ${tk(plan.budget - cost.total)} দিয়ে পদে বৈচিত্র্য আসবে।`)}
              </p>
              {!enough && (
                <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-sm">
                  {plan.priceTier === 'open_market' && (
                    <button type="button" className={btn.link} onClick={() => onUpdate({ priceTier: 'tcb_subsidized' })}>
                      {tr('Use TCB prices', 'TCB দাম ধরুন')}
                    </button>
                  )}
                  {plan.mealsPerDay > 1 && (
                    <button type="button" className={btn.link} onClick={() => onUpdate({ mealsPerDay: plan.mealsPerDay - 1 })}>
                      {tr('One protein dish fewer a day', 'দিনে এক বেলা কম')}
                    </button>
                  )}
                  <button type="button" className={btn.link} onClick={() => onUpdate({ budget: Math.ceil(cost.total / 50) * 50 })}>
                    {tr(`Set budget to ${tk(Math.ceil(cost.total / 50) * 50)}`, `বাজেট ${tk(Math.ceil(cost.total / 50) * 50)} করুন`)}
                  </button>
                </div>
              )}
            </div>
          </div>
          <p className="mt-3 text-xs text-ink-3">
            {tr(`About ${tk(cost.perPersonPerDay, 2)} per person per day.`, `জনপ্রতি দিনে প্রায় ${tk(cost.perPersonPerDay, 2)}।`)}
          </p>
        </Card>
      )}

      {/* 4. Next steps */}
      <div className="grid gap-3 sm:grid-cols-2">
        <button type="button" className={cx(btn.primary, 'h-14 text-base sm:col-span-2')} onClick={() => onNavigate('plan')}>
          <CalendarDays className="h-5 w-5" />
          {tr('See my weekly menu', 'সাপ্তাহিক মেনু দেখুন')}
        </button>
        <NextLink icon={<ShoppingBasket className="h-5 w-5" />} onClick={() => onNavigate('shopping')}>
          {tr('Shopping list', 'বাজারের তালিকা')}
        </NextLink>
        <NextLink icon={<Soup className="h-5 w-5" />} onClick={() => onNavigate('combos')}>
          {tr('Affordable food combos', 'সাশ্রয়ী খাবারের জোড়া')}
        </NextLink>
        <NextLink icon={<MessageCircleQuestion className="h-5 w-5" />} onClick={() => onNavigate('ask')} className="sm:col-span-2">
          {tr('Ask a question in your own words', 'নিজের ভাষায় প্রশ্ন করুন')}
        </NextLink>
      </div>

      <EaseRating lang={lang} role={advisor.who === 'self' ? 'student' : 'family'} onPilot={() => onNavigate('pilot')} />

      <p className="text-center text-xs text-ink-3">
        {tr('General guidance, not medical advice.', 'এটি সাধারণ নির্দেশনা, চিকিৎসা পরামর্শ নয়।')}
      </p>
    </div>
  )
}

function NextLink({
  icon,
  children,
  onClick,
  className,
}: {
  icon: ReactNode
  children: ReactNode
  onClick: () => void
  className?: string
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cx(
        'flex h-14 items-center gap-3 rounded-xl border border-line-strong bg-surface px-4 text-left text-sm font-semibold text-ink transition hover:border-brand hover:text-brand',
        className
      )}
    >
      <span className="text-brand">{icon}</span>
      <span className="flex-1">{children}</span>
      <ArrowRight className="h-4 w-4 text-ink-3" />
    </button>
  )
}

/** One-tap ease score (1–5) sent to the pilot check-in, asked once per device. */
function EaseRating({ lang, role, onPilot }: { lang: Lang; role: 'family' | 'student'; onPilot: () => void }) {
  const tr = (en: string, bn: string) => (lang === 'bn' ? bn : en)
  const [sent, setSent] = useState(() => {
    try {
      return localStorage.getItem(EASE_KEY) === '1'
    } catch {
      return false
    }
  })
  const send = (ease: number) => {
    setSent(true)
    try {
      localStorage.setItem(EASE_KEY, '1')
    } catch {
      /* ignore */
    }
    pilot.checkin({ ease, role, lang }).catch(() => undefined)
  }
  const faces: Array<[number, string, string, string]> = [
    [1, '😣', 'Very hard', 'খুব কঠিন'],
    [2, '😕', 'Hard', 'কঠিন'],
    [3, '😐', 'OK', 'মোটামুটি'],
    [4, '🙂', 'Easy', 'সহজ'],
    [5, '😄', 'Very easy', 'খুব সহজ'],
  ]
  return (
    <Card className="text-center">
      {sent ? (
        <p className="text-sm text-ink-2">
          {tr('Thank you! Want to help us test Sampurna?', 'ধন্যবাদ! সম্পূর্ণা পরীক্ষায় সাহায্য করবেন?')}{' '}
          <button type="button" className={btn.link} onClick={onPilot}>
            {tr('Join the pilot', 'পাইলটে যোগ দিন')}
          </button>
        </p>
      ) : (
        <>
          <div className="text-sm font-medium text-ink">{tr('How easy was this to use?', 'ব্যবহার করা কতটা সহজ লাগল?')}</div>
          <div className="mt-3 flex justify-center gap-1 sm:gap-3">
            {faces.map(([v, face, en, bn]) => (
              <button
                key={v}
                type="button"
                onClick={() => send(v)}
                aria-label={tr(en, bn)}
                className="flex w-14 flex-col items-center gap-1 rounded-xl py-2 text-ink-3 transition hover:bg-brand-soft hover:text-brand"
              >
                <span className="text-2xl leading-none" aria-hidden>
                  {face}
                </span>
                <span className="text-[11px]">{tr(en, bn)}</span>
              </button>
            ))}
          </div>
        </>
      )}
    </Card>
  )
}
