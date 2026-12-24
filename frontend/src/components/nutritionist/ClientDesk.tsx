import { useEffect, useState } from 'react'
import { AlertTriangle, BadgeCheck, CalendarDays, CheckCircle2, ChevronDown, Copy, Eye, FlaskConical, MessageSquareReply, Plus, Printer, Table2, Trash2, UserRound, X } from 'lucide-react'
import { reviews, type ClientRecord, type Condition } from '../../api'
import { num, taka } from '../../fmt'
import { FOOD_INFO, foodName } from '../../foods'
import { HOUSEHOLD_ALLERGENS } from '../../i18n'
import type { Ingredient, Lang } from '../../types'
import { Badge, Card, CardHeader, Chip, FieldLabel, NumberInput, Segmented, Skeleton, btn, cx, inputCls, table } from '../ui'
import { CONDITIONS, FRUIT_G, MILK_G, SIDE_VEG_G, memberLabel, type Plan } from '../consumer/household'
import { AnimalPicker, WeekGrid, foodAmount, menuHighlights } from '../consumer/MenuParts'
import { dishName, useMenu } from '../consumer/planMath'
import type { Dish } from '../consumer/weekMenu'
import { ProteinAdvisor } from '../consumer/ProteinAdvisor'
import { COLUMNS, buildChart, checksFor, foodTable, type Chart } from './chart'
import { ChartView } from './ChartView'

const DAILY_GRAMS: Record<string, number> = { fruit: FRUIT_G, milk: MILK_G, veg: SIDE_VEG_G, egg_farm: 50, peanut: 25 }

/** One client: check the chart the calculator made, change it, then approve it or ask for changes. */
export function ClientDesk({
  lang,
  client,
  plan,
  ingredients,
  baselines,
  onPlan,
  onNotes,
  onDecide,
  onDelete,
}: {
  lang: Lang
  client: ClientRecord
  plan: Plan
  ingredients: Ingredient[]
  baselines: Ingredient[]
  onPlan: (patch: Partial<Plan>) => void
  onNotes: (notes: string) => void
  onDecide: (status: 'approved' | 'changes', message: string, chart?: Chart) => Promise<boolean>
  onDelete: () => void
}) {
  const tr = (en: string, bn: string) => (lang === 'bn' ? bn : en)
  const n0 = (v: number, d = 0) => num(v, lang, d)
  const { dishes, menu, foods, busy, error } = useMenu(plan, ingredients, baselines)
  const [person, setPerson] = useState(0)
  const [message, setMessage] = useState(client.message)
  const [sending, setSending] = useState(false)
  const [failed, setFailed] = useState(false)
  const approved = client.status === 'approved'
  const nameOf = (id: string) => foodName(id, lang, foods[id]?.name ?? id)

  const who = Math.min(person, plan.members.length - 1)
  const t = menu && foodTable(plan, menu, foods, who)
  const checks = menu ? checksFor(plan, menu, foods) : []
  const alarms = checks.filter((c) => c.level === 'danger')

  const decide = async (status: 'approved' | 'changes') => {
    if (status === 'approved') {
      if (!menu) return
      if (alarms.length && !window.confirm(`${alarms.map((a) => tr(a.en, a.bn)).join('\n')}\n\n${tr('Approve anyway?', 'তবুও অনুমোদন করবেন?')}`)) return
    }
    setSending(true)
    setFailed(!(await onDecide(status, message.trim(), status === 'approved' ? buildChart(plan, menu!, foods) : undefined)))
    setSending(false)
  }

  const canAdd = ['fruit', 'milk', 'veg', 'egg_farm', 'peanut', ...Object.keys(foods)].filter(
    (id, i, all) => all.indexOf(id) === i && !(id in plan.daily) && !plan.excludeIds.includes(id) && !plan.avoidAllergens.some((a) => a === id || foods[id]?.allergens.includes(a))
  )

  return (
    <div className="min-w-0 space-y-6">
      <Card className="no-print">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="flex flex-wrap items-center gap-2 text-xl font-bold text-ink">
              {client.name} <StatusBadge lang={lang} status={client.status} />
            </h2>
            <p className="mt-0.5 text-sm text-ink-3">
              {client.status === 'pending'
                ? tr('Check the chart below, change what you need, then decide at the end.', 'নিচের তালিকাটি দেখুন, দরকারমতো বদলান, শেষে সিদ্ধান্ত দিন।')
                : approved
                  ? tr('The client can open this chart with its recipes. Changing anything withdraws it until you approve again.', 'ক্লায়েন্ট রেসিপিসহ এই তালিকা খুলতে পারেন। কিছু বদলালে আবার অনুমোদন না করা পর্যন্ত তা বন্ধ থাকবে।')
                  : tr('The client cannot see this chart yet.', 'ক্লায়েন্ট এখনও এই তালিকা দেখতে পান না।')}
            </p>
          </div>
          <button type="button" onClick={onDelete} className={btn.secondary}>
            <Trash2 className="h-3.5 w-3.5" />
            {tr('Delete client', 'ক্লায়েন্ট মুছুন')}
          </button>
        </div>
        <label className="mt-4 block">
          <FieldLabel>{tr('Note from the client, and your private notes', 'ক্লায়েন্টের কথা ও আপনার ব্যক্তিগত নোট')}</FieldLabel>
          <textarea value={client.notes} onChange={(e) => onNotes(e.target.value)} rows={2} maxLength={4000} placeholder={tr('Diet history, goals, follow-up date…', 'খাদ্যাভ্যাস, লক্ষ্য, ফলো-আপের তারিখ…')} className={cx(inputCls, 'w-full resize-y')} />
        </label>
      </Card>

      {approved && <Approved lang={lang} client={client} />}

      <Card className="no-print">
        <CardHeader icon={UserRound} title={tr('1. The client', '১. ক্লায়েন্ট')} subtitle={tr('Body weight and health condition set the needs the chart is checked against.', 'ওজন ও স্বাস্থ্যের অবস্থা থেকে চাহিদা ঠিক হয়, তার সাথেই তালিকা মেলানো হয়।')} />
        <div className="grid gap-6 xl:grid-cols-2">
          <ProteinAdvisor lang={lang} members={plan.members} onChange={(members) => onPlan({ members })} condition={plan.condition} expert />
          <div className="space-y-4">
            <label className="block">
              <FieldLabel>{tr('Health condition (first person)', 'স্বাস্থ্যের অবস্থা (প্রথম ব্যক্তি)')}</FieldLabel>
              <select value={plan.condition} onChange={(e) => onPlan({ condition: e.target.value as Condition })} className={cx(inputCls, 'h-11 w-full')}>
                {CONDITIONS.map((c) => (
                  <option key={c.id} value={c.id}>
                    {tr(c.en, c.bn)}
                  </option>
                ))}
              </select>
              {plan.condition !== 'none' && <span className="mt-1 block text-xs text-ink-3">{tr(CONDITIONS.find((c) => c.id === plan.condition)!.note_en, CONDITIONS.find((c) => c.id === plan.condition)!.note_bn)}</span>}
            </label>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <FieldLabel>{tr('Meals a day', 'দিনে কয় বেলা')}</FieldLabel>
                <Segmented size="lg" value={String(plan.mealsPerDay)} options={['1', '2', '3'].map((v) => [v, n0(Number(v))] as const)} onChange={(v) => onPlan({ mealsPerDay: Number(v) })} />
              </div>
              <label>
                <FieldLabel>{tr(`Money for ${plan.days} days`, `${n0(plan.days)} দিনের টাকা`)}</FieldLabel>
                <NumberInput min={0} max={1e8} value={plan.budget} onChange={(v) => v !== undefined && onPlan({ budget: v })} className={cx(inputCls, 'no-spin h-11 w-full tabular-nums')} />
              </label>
            </div>
            <div>
              <FieldLabel>{tr('Allergies — tap to avoid', 'অ্যালার্জি — বাদ দিতে চাপুন')}</FieldLabel>
              <div className="flex flex-wrap gap-2">
                {HOUSEHOLD_ALLERGENS.map((a) => {
                  const on = plan.avoidAllergens.includes(a.id)
                  return (
                    <Chip key={a.id} active={on} activeTone="danger" onClick={() => onPlan({ avoidAllergens: on ? plan.avoidAllergens.filter((x) => x !== a.id) : [...plan.avoidAllergens, a.id] })}>
                      {on && <X className="h-3 w-3" />}
                      {a[lang]}
                    </Chip>
                  )
                })}
              </div>
            </div>
          </div>
        </div>
      </Card>

      {error && (
        <Card tone="warn">
          <p className="text-sm text-warn-ink">{tr('Could not reach the calculator. Check your internet and try again.', 'হিসাব সার্ভারে পৌঁছানো যায়নি। ইন্টারনেট দেখে আবার চেষ্টা করুন।')}</p>
        </Card>
      )}
      {!menu || !dishes || !t ? (
        busy ? (
          <Skeleton className="h-72" />
        ) : (
          !error && (
            <Card tone="warn">
              <p className="text-sm text-warn-ink">{tr('No chart is possible with these choices. Bring back a removed food or an allergy.', 'এই শর্তে তালিকা সম্ভব নয়। বাদ দেওয়া খাবার বা অ্যালার্জি ফিরিয়ে আনুন।')}</p>
              <Removed />
            </Card>
          )
        )
      ) : (
        <div className={cx('no-print space-y-6 transition-opacity', busy && 'opacity-60')}>
          <Card>
            <CardHeader icon={CalendarDays} title={tr('2. The suggested chart', '২. প্রস্তাবিত তালিকা')} subtitle={tr('Worked out from the needs and the budget. Change any meal.', 'চাহিদা ও বাজেট থেকে হিসাব করা। যেকোনো বেলা বদলাতে পারেন।')} />
            <div className="mb-4 flex flex-wrap gap-2">
              {menuHighlights(menu, lang).map((x) => (
                <Badge key={x}>{x}</Badge>
              ))}
            </div>
            <WeekGrid lang={lang} week={menu.week} dishes={dishes} swaps={plan.swaps} onSwap={(swaps) => onPlan({ swaps })} />
            <div className="mt-5 max-w-lg border-t border-line pt-4">
              <AnimalPicker lang={lang} plan={plan} onChange={onPlan} />
            </div>
          </Card>

          <Card>
            <CardHeader
              icon={Table2}
              title={tr('3. Foods and the needs they fill', '৩. কোন খাবারে কোন চাহিদা মেটে')}
              subtitle={tr('Per person per day, uncooked. Percent of the daily need.', 'জনপ্রতি দিনে, কাঁচা ওজনে। দৈনিক চাহিদার শতাংশ।')}
              right={
                plan.members.length > 1 && (
                  <select aria-label={tr('Show for', 'কার হিসাব')} value={who} onChange={(e) => setPerson(Number(e.target.value))} className={cx(inputCls, 'h-9 py-1')}>
                    {plan.members.map((_, i) => (
                      <option key={i} value={i}>
                        {memberLabel(plan.members, i, lang)}
                      </option>
                    ))}
                  </select>
                )
              }
            />
            <div className={table.wrap}>
              <table className={table.table}>
                <thead>
                  <tr className={table.headRow}>
                    <th className={table.th}>{tr('Food', 'খাবার')}</th>
                    <th className={cx(table.th, 'text-right')}>{tr('A day', 'দিনে')}</th>
                    {[tr('Protein', 'প্রোটিন'), tr('Energy', 'শক্তি'), tr('Iron', 'আয়রন'), tr('Zinc', 'জিংক'), tr('Fibre', 'আঁশ')].map((h) => (
                      <th key={h} className={cx(table.th, 'text-right')}>
                        {h}
                      </th>
                    ))}
                    <th className={table.th} />
                  </tr>
                </thead>
                <tbody className={table.body}>
                  {t.rows.map(({ id, n }) => (
                    <tr key={id}>
                      <td className={cx(table.td, 'text-sm font-medium text-ink')}>
                        <span aria-hidden>{FOOD_INFO[id]?.emoji}</span> {nameOf(id)}
                        {id in menu.extras && <span className="block text-xs font-normal text-ink-3">{tr('every day', 'রোজ')}</span>}
                      </td>
                      <td className={cx(table.td, 'text-right whitespace-nowrap tabular-nums')}>{n0(n.grams)} {tr('g', 'গ্রা')}</td>
                      {COLUMNS.map((k) => {
                        const pct = (n[k] / t.needs[k]) * 100
                        return (
                          <td key={k} className={cx(table.td, 'text-right tabular-nums', pct >= 20 ? 'font-semibold text-brand' : 'text-ink-2')}>
                            {n0(pct)}%
                          </td>
                        )
                      })}
                      <td className={cx(table.td, 'text-right')}>
                        {id !== 'veg' && (
                          <button
                            type="button"
                            title={tr('Take this food out', 'এই খাবার বাদ দিন')}
                            aria-label={tr(`Take out ${nameOf(id)}`, `${nameOf(id)} বাদ দিন`)}
                            onClick={() => {
                              const { [id]: _gone, ...daily } = plan.daily
                              onPlan({ excludeIds: [...plan.excludeIds, id], daily })
                            }}
                            className="rounded-full p-1.5 text-ink-3 hover:bg-danger-soft hover:text-danger"
                          >
                            <X className="h-4 w-4" />
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr className="border-t-2 border-line-strong text-sm font-semibold text-ink">
                    <td className={table.td}>{tr('This chart gives', 'এই তালিকায় মোট')}</td>
                    <td />
                    {COLUMNS.map((k) => (
                      <td key={k} className={cx(table.td, 'text-right tabular-nums')}>
                        {n0((t.total[k] / t.needs[k]) * 100)}%
                        <span className="block text-[11px] font-normal whitespace-nowrap text-ink-3">
                          {n0(t.total[k])} / {n0(t.needs[k])} {k === 'kcal' ? 'kcal' : k === 'iron' || k === 'zinc' ? 'mg' : tr('g', 'গ্রা')}
                        </span>
                      </td>
                    ))}
                    <td />
                  </tr>
                </tfoot>
              </table>
            </div>
            <Removed />
            <div className="mt-4 border-t border-line pt-4">
              <FieldLabel>{tr('Keep these foods every day, whatever the budget', 'এই খাবারগুলো রোজ রাখুন, বাজেট যা-ই হোক')}</FieldLabel>
              <div className="flex flex-wrap items-center gap-2">
                {Object.entries(plan.daily).map(([id, g]) => (
                  <span key={id} className="inline-flex h-10 items-center gap-2 rounded-xl border border-brand/50 bg-brand-soft px-3 text-sm text-ink">
                    {nameOf(id)}
                    <NumberInput min={5} max={1000} value={g} aria-label={tr(`${nameOf(id)}, grams a day`, `${nameOf(id)}, দিনে গ্রাম`)} onChange={(v) => v && onPlan({ daily: { ...plan.daily, [id]: v } })} className="no-spin w-14 rounded-lg border border-line-strong bg-surface px-1.5 py-1 text-right tabular-nums" />
                    {tr('g', 'গ্রাম')}
                    <button
                      type="button"
                      aria-label={tr(`Stop adding ${nameOf(id)} every day`, `${nameOf(id)} রোজ আর নয়`)}
                      onClick={() => {
                        const { [id]: _gone, ...daily } = plan.daily
                        onPlan({ daily })
                      }}
                    >
                      <X className="h-4 w-4 text-ink-3 hover:text-danger" />
                    </button>
                  </span>
                ))}
                <span className="relative inline-flex">
                  <Plus className="pointer-events-none absolute top-3 left-3 h-4 w-4 text-brand" />
                  <select value="" aria-label={tr('Add a food for every day', 'রোজের খাবার যোগ করুন')} onChange={(e) => onPlan({ daily: { ...plan.daily, [e.target.value]: DAILY_GRAMS[e.target.value] ?? 30 } })} className={cx(inputCls, 'h-10 max-w-60 py-1 pl-9')}>
                    <option value="">{tr('Add a food', 'খাবার যোগ করুন')}</option>
                    {canAdd.map((id) => (
                      <option key={id} value={id}>
                        {nameOf(id)}
                      </option>
                    ))}
                  </select>
                </span>
              </div>
            </div>
          </Card>

          <Card>
            <CardHeader icon={FlaskConical} title={tr('4. Recipe analysis', '৪. রেসিপি বিশ্লেষণ')} subtitle={tr('Protein quality of each dish in the chart (FAO 2013). Only you see this.', 'তালিকার প্রতিটি পদের প্রোটিনের মান (FAO ২০১৩)। শুধু আপনিই দেখেন।')} />
            <div className="divide-y divide-line">
              {[...new Map(menu.week.flat().map((d) => [d.id, d])).values()].map((d) => (
                <DishAnalysis key={d.id} lang={lang} dish={d} />
              ))}
            </div>
          </Card>

          <Card>
            <CardHeader icon={BadgeCheck} title={tr('5. Your decision', '৫. আপনার সিদ্ধান্ত')} subtitle={tr('Automatic checks help you look; the decision is yours.', 'স্বয়ংক্রিয় যাচাই শুধু সাহায্যের জন্য; সিদ্ধান্ত আপনার।')} />
            <ul className="space-y-1.5 text-sm">
              {checks.map((c) => (
                <li key={c.en} className={cx('flex items-start gap-2', c.level === 'ok' ? 'text-ink-2' : c.level === 'warn' ? 'text-warn-ink' : 'font-semibold text-danger-ink')}>
                  {c.level === 'ok' ? <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-brand" /> : <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />}
                  {tr(c.en, c.bn)}
                </li>
              ))}
            </ul>
            <p className="mt-2 text-xs text-ink-3">{tr('These cover the planned meals only, not other food in the day. Vitamins and calcium are not checked here.', 'শুধু পরিকল্পিত বেলার হিসাব, দিনের অন্য খাবার নয়। ভিটামিন ও ক্যালসিয়াম এখানে দেখা হয় না।')}</p>
            <label className="mt-4 block">
              <FieldLabel>{tr('Message to the client', 'ক্লায়েন্টকে বার্তা')}</FieldLabel>
              <textarea value={message} onChange={(e) => setMessage(e.target.value)} rows={3} maxLength={2000} placeholder={tr('Advice, how to follow the chart, or what you need changed…', 'পরামর্শ, কীভাবে মানবেন, বা কী বদলাতে হবে…')} className={cx(inputCls, 'w-full resize-y')} />
            </label>
            <div className="mt-3 flex flex-wrap gap-3">
              <button type="button" disabled={sending || busy || error} onClick={() => decide('approved')} className={cx(btn.primary, 'h-12 px-5')}>
                <BadgeCheck className="h-4 w-4" />
                {approved ? tr('Approve again', 'আবার অনুমোদন করুন') : tr('Approve this chart', 'তালিকা অনুমোদন করুন')}
              </button>
              <button type="button" disabled={sending || !message.trim()} onClick={() => decide('changes')} className={cx(btn.secondary, 'h-12 px-5 text-sm')}>
                <MessageSquareReply className="h-4 w-4" />
                {tr('Ask for changes', 'বদলাতে বলুন')}
              </button>
            </div>
            {!message.trim() && <p className="mt-2 text-xs text-ink-3">{tr('Write a message to ask for changes.', 'বদলাতে বললে আগে বার্তা লিখুন।')}</p>}
            {failed && <p className="mt-2 text-sm text-danger-ink">{tr('Not saved. Check your internet and try again.', 'সংরক্ষণ হয়নি। ইন্টারনেট দেখে আবার চেষ্টা করুন।')}</p>}
          </Card>
        </div>
      )}
    </div>
  )

  function Removed() {
    if (!plan.excludeIds.length) return null
    return (
      <div className="mt-3 flex flex-wrap items-center gap-2 text-xs text-ink-3">
        {tr('Taken out, tap to bring back:', 'বাদ দেওয়া, ফেরাতে চাপুন:')}
        {plan.excludeIds.map((id) => (
          <Chip key={id} onClick={() => onPlan({ excludeIds: plan.excludeIds.filter((x) => x !== id) })}>
            {nameOf(id)} <Plus className="h-3 w-3" />
          </Chip>
        ))}
      </div>
    )
  }
}

export function StatusBadge({ lang, status }: { lang: Lang; status: ClientRecord['status'] }) {
  const [tone, en, bn] = (
    {
      draft: ['neutral', 'Draft', 'খসড়া'],
      pending: ['warn', 'Waiting for you', 'আপনার অপেক্ষায়'],
      changes: ['teal', 'Changes asked', 'বদলাতে বলা হয়েছে'],
      approved: ['brand', 'Approved', 'অনুমোদিত'],
    } as const
  )[status]
  return <Badge tone={tone}>{lang === 'bn' ? bn : en}</Badge>
}

function DishAnalysis({ lang, dish }: { lang: Lang; dish: Dish }) {
  const tr = (en: string, bn: string) => (lang === 'bn' ? bn : en)
  const n0 = (v: number, d = 0) => num(v, lang, d)
  const s = dish.score
  return (
    <details className="group py-3">
      <summary className="flex cursor-pointer list-none flex-wrap items-center gap-x-3 gap-y-1 [&::-webkit-details-marker]:hidden">
        <span className="flex-1 basis-3/4 font-medium text-ink sm:basis-0">{dishName(dish, lang)}</span>
        <span className="text-xs text-ink-3 tabular-nums">
          DIAAS {n0(s.diaas_score * 100)}% · {tr('weakest', 'দুর্বলতম')}: {tr(s.limiting_aa_label_en, s.limiting_aa_label_bn)}
        </span>
        <ChevronDown className="h-4 w-4 text-ink-3 transition group-open:rotate-180" />
      </summary>
      <p className="mt-2 text-sm text-ink-2">
        {s.items.map((i) => foodAmount(i.id, i.grams, lang)).join(' + ')} · {n0(s.total_protein_g, 1)} {tr('g protein', 'গ্রাম প্রোটিন')} · {taka(s.cost_bdt, lang, 1)}
      </p>
      <div className="mt-3 grid gap-x-8 gap-y-2 sm:grid-cols-2">
        {s.amino_acids.map((a) => (
          <div key={a.code} className="flex items-center gap-2 text-xs">
            <span className={cx('w-32 shrink-0', a.is_limiting ? 'font-semibold text-ink' : 'text-ink-2')}>{tr(a.name_en, a.name_bn)}</span>
            <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-muted">
              <span className={cx('block h-full rounded-full', a.sufficiency_pct >= 99.5 ? 'bg-brand-solid' : 'bg-warn')} style={{ width: `${Math.min(100, a.sufficiency_pct / 2)}%` }} />
            </span>
            <span className="w-11 text-right text-ink tabular-nums">{n0(a.sufficiency_pct)}%</span>
          </div>
        ))}
      </div>
      <p className="mt-2 text-xs text-ink-3">{tr('100% (half of the bar) is enough. This is the dish without its rice or ruti.', '১০০% (দাগের অর্ধেক) হলেই যথেষ্ট। সাথের ভাত বা রুটি ছাড়া হিসাব।')}</p>
    </details>
  )
}

/** After approval: the client's link, and the chart with recipes exactly as the client sees it. */
function Approved({ lang, client }: { lang: Lang; client: ClientRecord }) {
  const tr = (en: string, bn: string) => (lang === 'bn' ? bn : en)
  const [answer, setAnswer] = useState<Awaited<ReturnType<typeof reviews.read>> | null>(null)
  const [copied, setCopied] = useState(false)
  const [open, setOpen] = useState(false)
  useEffect(() => {
    let live = true
    reviews.read(client.token).then((a) => live && setAnswer(a)).catch(() => live && setAnswer(null))
    return () => {
      live = false
    }
  }, [client.token, client.updated])
  const url = `${window.location.origin}/?review=${client.token}`
  return (
    <Card tone="brand">
      <CardHeader icon={BadgeCheck} title={tr('Approved: recipes are open to the client', 'অনুমোদিত: ক্লায়েন্ট এখন রেসিপি দেখতে পাবেন')} />
      <div className="no-print flex flex-wrap gap-2">
        <input readOnly value={url} aria-label={tr("Client's link", 'ক্লায়েন্টের লিংক')} onFocus={(e) => e.target.select()} className={cx(inputCls, 'min-w-0 flex-1 basis-60 py-1.5 text-xs')} />
        <button type="button" className={btn.secondary} onClick={() => navigator.clipboard?.writeText(url).then(() => setCopied(true)).catch(() => undefined)}>
          <Copy className="h-3.5 w-3.5" />
          {copied ? tr('Copied', 'কপি হয়েছে') : tr('Copy link', 'লিংক কপি')}
        </button>
        <button type="button" className={btn.secondary} aria-expanded={open} onClick={() => setOpen(!open)}>
          <Eye className="h-3.5 w-3.5" />
          {open ? tr('Hide chart and recipes', 'তালিকা ও রেসিপি লুকান') : tr('Show chart and recipes', 'তালিকা ও রেসিপি দেখুন')}
        </button>
        {open && (
          <button type="button" className={btn.secondary} onClick={() => window.print()}>
            <Printer className="h-3.5 w-3.5" />
            {tr('Print', 'প্রিন্ট')}
          </button>
        )}
      </div>
      <p className="no-print mt-2 text-xs text-ink-3">{tr('Anyone with this link can read the chart and your message. Your notes are never shown.', 'এই লিংক যার কাছে থাকবে সে তালিকা ও আপনার বার্তা পড়তে পারবে। আপনার নোট কখনও দেখানো হয় না।')}</p>
      {open && answer?.chart && (
        <div className="mt-5">
          <h2 className="text-lg font-bold text-ink">{answer.name}</h2>
          {answer.reviewer && <p className="text-sm text-ink-2">{tr(`Checked by ${answer.reviewer}`, `যাচাই করেছেন ${answer.reviewer}`)}</p>}
          {answer.message && <p className="mt-2 text-sm whitespace-pre-wrap text-ink">{answer.message}</p>}
          <div className="mt-4">
            <ChartView lang={lang} chart={answer.chart} />
          </div>
        </div>
      )}
    </Card>
  )
}
