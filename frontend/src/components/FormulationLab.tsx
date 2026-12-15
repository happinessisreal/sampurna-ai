import { useState, type Dispatch, type SetStateAction } from 'react'
import { AlertTriangle, ChevronDown, Lock, SlidersHorizontal, X } from 'lucide-react'
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ReferenceLine,
  ResponsiveContainer,
  Scatter,
  ScatterChart,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { num, taka } from '../fmt'
import { FOOD_INFO, foodBlurb, foodName } from '../foods'
import { ALLERGEN_OPTIONS, COPY, MODE_OPTIONS } from '../i18n'
import { cssVar } from '../theme'
import { Hint } from './Hint'
import { Badge, Card, CardHeader, Chip, FieldLabel, Kpi, Segmented, Skeleton, chartColors, cx, table } from './ui'
import type {
  BaselineComparisonItem,
  BlendScore,
  Ingredient,
  Lang,
  OptimizeRequest,
  OptimizeResponse,
  ParetoPoint,
  ParetoResponse,
} from '../types'

interface Props {
  lang: Lang
  variant: 'nutrition' | 'business'
  req: OptimizeRequest
  setReq: Dispatch<SetStateAction<OptimizeRequest>>
  result: OptimizeResponse | null
  pareto: ParetoResponse | null
  ingredients: Ingredient[]
  onSelectParetoPoint: (pt: ParetoPoint) => void
}

export function FormulationLab({
  lang,
  variant,
  req,
  setReq,
  result,
  pareto,
  ingredients,
  onSelectParetoPoint,
}: Props) {
  const t = COPY[lang]
  const tr = (en: string, bn: string) => (lang === 'bn' ? bn : en)
  const n = (v: number, d = 0) => num(v, lang, d)
  const tk = (v: number, d = 0) => taka(v, lang, d)
  const [selectedParetoId, setSelectedParetoId] = useState<string | null>(null)
  const nutrition = variant === 'nutrition'

  const score = result?.score ?? null
  const baselines = result?.baselines ?? []
  const chicken = baselines.find((b) => b.baseline_id === 'chicken_broiler')
  const set = (patch: Partial<OptimizeRequest>) => setReq((prev) => ({ ...prev, ...patch }))
  const toggleIn = (list: string[], id: string) => (list.includes(id) ? list.filter((x) => x !== id) : [...list, id])
  const ingName = (id: string, fallback: string) => foodName(id, lang, fallback)

  const modes = MODE_OPTIONS.filter((m) => !(nutrition && m.id === 'meat_analogue'))

  return (
    <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12">
      {/* ---------- Settings ---------- */}
      <div className="lg:sticky lg:top-24 lg:col-span-4 xl:col-span-3">
        <Card>
          <CardHeader icon={SlidersHorizontal} title={t.controls_title} />
          <div className="space-y-6">
            <div>
              <FieldLabel>{t.goal_label}</FieldLabel>
              <div className="space-y-1" role="radiogroup" aria-label={t.goal_label}>
                {modes.map((m) => {
                  const active = req.mode === m.id
                  return (
                    <button
                      key={m.id}
                      type="button"
                      role="radio"
                      aria-checked={active}
                      onClick={() => set({ mode: m.id })}
                      className={cx(
                        'flex w-full items-start gap-3 rounded-xl px-3 py-2.5 text-left transition',
                        active ? 'bg-brand-soft' : 'hover:bg-muted'
                      )}
                    >
                      <span
                        className={cx(
                          'mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full border-2',
                          active ? 'border-brand' : 'border-line-strong'
                        )}
                      >
                        {active && <span className="h-1.5 w-1.5 rounded-full bg-brand-solid" />}
                      </span>
                      <span>
                        <span className={cx('block text-sm font-medium', active ? 'text-brand' : 'text-ink')}>
                          {lang === 'bn' ? m.title_bn : m.title_en}
                        </span>
                        <span className="block text-xs text-ink-3">{lang === 'bn' ? m.sub_bn : m.sub_en}</span>
                      </span>
                    </button>
                  )
                })}
              </div>
            </div>

            {nutrition && (
              <div>
                <FieldLabel>
                  {t.standard_label}
                  <Hint lang={lang} term="quality" />
                </FieldLabel>
                <Segmented
                  value={req.standard}
                  options={[
                    ['fao_2013_diaas', 'DIAAS'],
                    ['who_2007_pdcaas', 'PDCAAS'],
                  ]}
                  onChange={(v) => set({ standard: v })}
                />
              </div>
            )}

            {nutrition && (
              <div>
                <FieldLabel right={<span className="text-xs font-semibold text-ink tabular-nums">{n(req.min_score, 2)}</span>}>
                  {t.min_score_label}
                </FieldLabel>
                <input
                  type="range"
                  aria-label={t.min_score_label}
                  min={0.75}
                  max={1.15}
                  step={0.05}
                  value={req.min_score}
                  onChange={(e) => set({ min_score: parseFloat(e.target.value) })}
                  className="w-full accent-brand"
                />
                <div className="mt-1 flex justify-between text-xs text-ink-3">
                  <span>{n(0.75, 2)}</span>
                  <span>{tr('1.00 = complete', '১.০০ = সম্পূর্ণ')}</span>
                  <span>{n(1.15, 2)}</span>
                </div>
              </div>
            )}

            <div>
              <FieldLabel
                right={
                  <span className="text-xs font-semibold text-ink tabular-nums">
                    {req.max_budget_bdt === null ? t.no_budget : tk(req.max_budget_bdt)}
                  </span>
                }
              >
                {t.budget_label}
              </FieldLabel>
              <input
                type="range"
                aria-label={t.budget_label}
                min={5}
                max={40}
                step={1}
                value={req.max_budget_bdt ?? 40}
                onChange={(e) => {
                  const v = parseFloat(e.target.value)
                  set({ max_budget_bdt: v >= 40 ? null : v })
                }}
                className="w-full accent-brand"
              />
              <div className="mt-1 flex justify-between text-xs text-ink-3">
                <span>{tk(5)}</span>
                <span>{t.no_budget}</span>
              </div>
            </div>

            <div>
              <FieldLabel>
                {t.price_tier_label}
                <Hint lang={lang} term="price_tier" />
              </FieldLabel>
              <Segmented
                value={req.price_tier}
                options={[
                  ['open_market', t.open_market],
                  ['tcb_subsidized', t.tcb_subsidized],
                ]}
                onChange={(v) => set({ price_tier: v })}
              />
            </div>

            <div>
              <FieldLabel>{t.allergens_label}</FieldLabel>
              <div className="flex flex-wrap gap-2">
                {ALLERGEN_OPTIONS.map((a) => {
                  const on = req.excluded_allergens.includes(a.id)
                  return (
                    <Chip
                      key={a.id}
                      active={on}
                      activeTone="danger"
                      onClick={() => set({ excluded_allergens: toggleIn(req.excluded_allergens, a.id) })}
                    >
                      {on && <X className="h-3 w-3" />}
                      {a[lang]}
                    </Chip>
                  )
                })}
              </div>
            </div>

            <details className="group border-t border-line pt-4">
              <summary className="flex cursor-pointer list-none items-center justify-between text-xs font-medium text-ink-2 [&::-webkit-details-marker]:hidden">
                {t.customize_ing}
                <ChevronDown className="h-4 w-4 text-ink-3 transition group-open:rotate-180" />
              </summary>
              <ul className="mt-3 max-h-80 space-y-0.5 overflow-y-auto pr-1">
                {ingredients.map((ing) => {
                  const pinned = req.include_ids.includes(ing.id)
                  const excluded = req.exclude_ids.includes(ing.id)
                  const price =
                    req.price_overrides[ing.id] ??
                    (req.price_tier === 'tcb_subsidized' ? ing.price_bdt_per_kg_tcb : ing.price_bdt_per_kg_open)
                  return (
                    <li key={ing.id} className="flex items-center gap-1.5 rounded-lg py-1">
                      <span
                        className={cx('min-w-0 flex-1 truncate text-xs', excluded ? 'text-ink-3 line-through' : 'text-ink')}
                        title={foodBlurb(ing.id, lang)}
                      >
                        {ingName(ing.id, lang === 'bn' ? ing.name_bn : ing.name)}
                      </span>
                      <input
                        type="number"
                        min={1}
                        aria-label={tr('Price per kg', 'কেজিপ্রতি দাম')}
                        value={price}
                        onChange={(e) => {
                          const v = parseFloat(e.target.value)
                          if (!Number.isNaN(v) && v > 0) set({ price_overrides: { ...req.price_overrides, [ing.id]: v } })
                        }}
                        className="no-spin w-14 rounded-md border border-line-strong bg-canvas px-1.5 py-0.5 text-right text-xs text-ink tabular-nums outline-none focus:border-brand"
                      />
                      <button
                        type="button"
                        title={t.pin}
                        aria-label={`${t.pin}: ${ing.name}`}
                        aria-pressed={pinned}
                        onClick={() =>
                          set({
                            include_ids: toggleIn(req.include_ids, ing.id),
                            exclude_ids: req.exclude_ids.filter((x) => x !== ing.id),
                          })
                        }
                        className={cx('rounded-md p-1 transition', pinned ? 'bg-brand-solid text-on-brand' : 'text-ink-3 hover:bg-muted')}
                      >
                        <Lock className="h-3 w-3" />
                      </button>
                      <button
                        type="button"
                        title={t.exclude}
                        aria-label={`${t.exclude}: ${ing.name}`}
                        aria-pressed={excluded}
                        onClick={() =>
                          set({
                            exclude_ids: toggleIn(req.exclude_ids, ing.id),
                            include_ids: req.include_ids.filter((x) => x !== ing.id),
                          })
                        }
                        className={cx('rounded-md p-1 transition', excluded ? 'bg-danger-solid text-white' : 'text-ink-3 hover:bg-muted')}
                      >
                        <X className="h-3 w-3" />
                      </button>
                    </li>
                  )
                })}
              </ul>
              <p className="mt-2 text-xs text-ink-3">
                {tr('Lock = always use · ✕ = never use · prices in ৳ per kg', 'লক = সবসময় · ✕ = কখনো নয় · দাম কেজিপ্রতি ৳')}
              </p>
            </details>
          </div>
        </Card>
      </div>

      {/* ---------- Results ---------- */}
      <div className="space-y-6 lg:col-span-8 xl:col-span-9">
        {!result && (
          <>
            <div className="grid grid-cols-2 gap-4 xl:grid-cols-4">
              {[0, 1, 2, 3].map((i) => (
                <Skeleton key={i} className="h-28" />
              ))}
            </div>
            <Skeleton className="h-80" />
          </>
        )}
        {result && !result.feasible && (
          <Card tone="warn">
            <div className="flex items-start gap-3 text-warn-ink">
              <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0" />
              <div>
                <div className="text-sm font-semibold">{lang === 'bn' ? result.message_bn : result.message_en}</div>
                <p className="mt-1 text-sm">{lang === 'bn' ? result.diagnostic_hint_bn : result.diagnostic_hint_en}</p>
              </div>
            </div>
          </Card>
        )}

        {score && (
          <>
            <div className="grid grid-cols-2 gap-4 xl:grid-cols-4">
              {nutrition ? (
                <>
                  <QualityKpi lang={lang} score={score} />
                  <Kpi
                    label={t.kpi_limiting}
                    hint={<Hint lang={lang} term="amino" />}
                    value={<span className="text-lg">{lang === 'bn' ? score.limiting_aa_label_bn : score.limiting_aa_label_en}</span>}
                    footer={
                      <Badge tone="neutral">
                        {n(score.amino_acids.find((a) => a.is_limiting)?.sufficiency_pct ?? 0)}% {tr('of need', 'চাহিদার')}
                      </Badge>
                    }
                  />
                  <Kpi
                    label={t.kpi_energy}
                    value={`${n(4 * (score.total_protein_g + score.carbs_g) + 9 * score.fat_g)} kcal`}
                    footer={
                      <span className="text-xs text-ink-3">
                        {tr('Protein', 'প্রোটিন')} {n(score.total_protein_g)} · {tr('Carbs', 'শর্করা')} {n(score.carbs_g)} ·{' '}
                        {tr('Fat', 'চর্বি')} {n(score.fat_g)} {tr('g', 'গ্রা')}
                      </span>
                    }
                  />
                  <CostKpi lang={lang} score={score} chicken={chicken} />
                </>
              ) : (
                <>
                  <CostKpi lang={lang} score={score} chicken={chicken} />
                  <Kpi
                    label={t.kpi_co2}
                    hint={<Hint lang={lang} term="co2" />}
                    value={
                      <>
                        {n(score.co2e_per_20g_protein_g)} <span className="text-base font-normal text-ink-3">g CO₂e</span>
                      </>
                    }
                    footer={
                      chicken && (
                        <Badge>
                          −{n(Math.abs(chicken.co2e_change_pct))}% {tr('vs chicken', 'মুরগির চেয়ে')}
                        </Badge>
                      )
                    }
                  />
                  <QualityKpi lang={lang} score={score} />
                  <Kpi
                    label={t.kpi_palatability}
                    hint={<Hint lang={lang} term="palatability" />}
                    value={
                      result?.sensory ? (
                        <>
                          {n(result.sensory.overall_palatability_index)}
                          <span className="text-base font-normal text-ink-3"> / {n(100)}</span>
                        </>
                      ) : (
                        '—'
                      )
                    }
                    footer={<Badge tone="neutral">{t.model_badge}</Badge>}
                  />
                </>
              )}
            </div>

            {nutrition ? (
              <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
                <AminoChart lang={lang} score={score} className="xl:col-span-7" />
                <NutrientPanel lang={lang} score={score} className="xl:col-span-5" />
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
                <ParetoChart
                  lang={lang}
                  pareto={pareto}
                  selectedId={selectedParetoId}
                  onSelect={(pt) => {
                    setSelectedParetoId(pt.id)
                    onSelectParetoPoint(pt)
                  }}
                  className="xl:col-span-7"
                />
                <Comparison lang={lang} score={score} baselines={baselines} focus="cost" className="xl:col-span-5" />
              </div>
            )}

            <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
              <Card className="xl:col-span-12">
                <CardHeader
                  title={t.ing_table_title}
                  subtitle={tr(
                    `${n(score.total_mass_g, 1)} g of dry food gives ${n(score.total_protein_g)} g of protein`,
                    `${n(score.total_mass_g, 1)} গ্রাম শুকনো খাবারে ${n(score.total_protein_g)} গ্রাম প্রোটিন`
                  )}
                />
                <div className={table.wrap}>
                  <table className={table.table}>
                    <thead>
                      <tr className={table.headRow}>
                        <th className={table.th}>{t.col_ing}</th>
                        <th className={cx(table.th, 'text-right')}>{t.col_grams}</th>
                        <th className={cx(table.th, 'text-right')}>{t.col_share}</th>
                        <th className={cx(table.th, 'text-right')}>{t.col_protein}</th>
                        <th className={cx(table.th, 'text-right')}>{t.col_cost}</th>
                        <th className={cx(table.th, 'text-right')}>{t.col_status}</th>
                      </tr>
                    </thead>
                    <tbody className={table.body}>
                      {score.items.map((item) => (
                        <tr key={item.id}>
                          <td className={table.td}>
                            <div className="flex items-start gap-2.5">
                              <span className="text-base leading-5" aria-hidden>
                                {FOOD_INFO[item.id]?.emoji}
                              </span>
                              <div>
                                <div className="text-sm font-medium text-ink">
                                  {ingName(item.id, lang === 'bn' ? item.name_bn : item.name)}
                                </div>
                                {FOOD_INFO[item.id] && (
                                  <div className="max-w-lg text-xs text-ink-3">
                                    {lang === 'bn' ? FOOD_INFO[item.id].why_bn : FOOD_INFO[item.id].why_en}
                                  </div>
                                )}
                              </div>
                            </div>
                          </td>
                          <td className={cx(table.td, 'text-right whitespace-nowrap tabular-nums')}>
                            {n(item.grams, 1)} {tr('g', 'গ্রা')}
                          </td>
                          <td className={cx(table.td, 'text-right whitespace-nowrap tabular-nums')}>{n(item.mass_share_pct)}%</td>
                          <td className={cx(table.td, 'text-right whitespace-nowrap tabular-nums')}>
                            {n(item.protein_g, 1)} {tr('g', 'গ্রা')}
                          </td>
                          <td className={cx(table.td, 'text-right whitespace-nowrap tabular-nums')}>{tk(item.cost_bdt, 2)}</td>
                          <td className={cx(table.td, 'text-right')}>
                            <Badge tone={item.verified ? 'brand' : 'warn'}>{item.verified ? t.verified_ok : t.proxy_warn}</Badge>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                {score.has_unverified_inputs && (
                  <p className="mt-3 text-xs text-ink-3">
                    {tr('Prices or climate figures are estimates for: ', 'দাম বা জলবায়ুর হিসাব আনুমানিক: ')}
                    {score.items
                      .filter((i) => !i.verified)
                      .map((i) => ingName(i.id, lang === 'bn' ? i.name_bn : i.name))
                      .join(', ')}
                  </p>
                )}
              </Card>
              {nutrition && (
                <Comparison lang={lang} score={score} baselines={baselines} focus="quality" wide className="xl:col-span-12" />
              )}
            </div>
          </>
        )}
      </div>
    </div>
  )
}

/* ---------- Pieces ---------- */

function QualityKpi({ lang, score }: { lang: Lang; score: BlendScore }) {
  const t = COPY[lang]
  return (
    <Kpi
      label={`${t.kpi_quality} · ${score.standard === 'fao_2013_diaas' ? 'DIAAS' : 'PDCAAS'}`}
      hint={<Hint lang={lang} term="quality" />}
      value={num(score.active_quality_score, lang, 2)}
      footer={
        <Badge tone={score.is_complete_protein ? 'brand' : 'warn'}>
          {score.is_complete_protein
            ? lang === 'bn'
              ? 'সম্পূর্ণ প্রোটিন'
              : 'Complete protein'
            : lang === 'bn'
              ? 'অসম্পূর্ণ'
              : 'Incomplete'}
        </Badge>
      }
    />
  )
}

function CostKpi({ lang, score, chicken }: { lang: Lang; score: BlendScore; chicken?: BaselineComparisonItem }) {
  const t = COPY[lang]
  return (
    <Kpi
      label={t.kpi_cost}
      hint={<Hint lang={lang} term="serving" />}
      value={taka(score.cost_per_20g_protein_bdt, lang, 2)}
      footer={
        chicken && (
          <Badge>
            −{num(Math.abs(chicken.cost_change_pct), lang)}% {lang === 'bn' ? 'মুরগির চেয়ে' : 'vs chicken'}
          </Badge>
        )
      }
    />
  )
}

function AminoChart({ lang, score, className }: { lang: Lang; score: BlendScore; className?: string }) {
  const t = COPY[lang]
  const c = chartColors(cssVar)
  // Round axis that always shows the 100% "enough" line: 0, 25, 50 … or 0, 50, 100 …
  const top = Math.max(...score.amino_acids.map((a) => a.sufficiency_pct), 100)
  const step = top > 400 ? 100 : top > 145 ? 50 : 25
  const yMax = Math.max(125, Math.ceil((top + 5) / step) * step)
  const ticks = Array.from({ length: yMax / step + 1 }, (_, i) => i * step)
  return (
    <Card className={cx('flex flex-col', className)}>
      <CardHeader title={t.eaa_title} hint={<Hint lang={lang} term="amino" />} subtitle={t.eaa_sub} />
      <div className="min-h-60 w-full flex-1">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={score.amino_acids} margin={{ top: 8, right: 4, left: 0, bottom: 0 }}>
            <CartesianGrid stroke={c.grid} strokeDasharray="3 3" vertical={false} />
            <XAxis dataKey="short_label" fontSize={11} stroke={c.axis} tickLine={false} axisLine={{ stroke: c.grid }} />
            <YAxis
              fontSize={11}
              stroke={c.axis}
              tickLine={false}
              axisLine={false}
              width={44}
              domain={[0, yMax]}
              ticks={ticks}
              interval={0}
              tickFormatter={(v: number) => `${num(v, lang)}%`}
            />
            <Tooltip
              cursor={{ fill: c.muted }}
              content={({ active, payload }) => {
                if (!active || !payload?.length) return null
                const aa = payload[0].payload as BlendScore['amino_acids'][number]
                return (
                  <div className="rounded-xl border border-line bg-surface px-3 py-2 text-xs text-ink shadow-lg">
                    <div className="font-medium">{lang === 'bn' ? aa.name_bn : aa.name_en}</div>
                    <div className="text-ink-3 tabular-nums">
                      {num(aa.sufficiency_pct, lang)}% {lang === 'bn' ? 'চাহিদা পূরণ' : 'of need met'}
                    </div>
                  </div>
                )
              }}
            />
            <Bar dataKey="sufficiency_pct" radius={[6, 6, 0, 0]} isAnimationActive={false}>
              {score.amino_acids.map((aa) => (
                <Cell key={aa.code} fill={aa.is_limiting ? c.warn : c.brand} />
              ))}
            </Bar>
            {/* Drawn after the bars so the 100% "enough" line crosses them. */}
            <ReferenceLine y={100} stroke={c.ink} strokeOpacity={0.55} strokeDasharray="4 3" />
          </BarChart>
        </ResponsiveContainer>
      </div>
      <p className="mt-3 text-xs text-ink-3">
        {lang === 'bn'
          ? 'হলুদ বার = দুর্বলতম অ্যামিনো অ্যাসিড। সবগুলো ১০০%-এ পৌঁছালে প্রোটিন সম্পূর্ণ।'
          : 'Amber bar = the weakest amino acid. When every bar reaches 100%, the protein is complete.'}
      </p>
    </Card>
  )
}

function NutrientPanel({ lang, score, className }: { lang: Lang; score: BlendScore; className?: string }) {
  const t = COPY[lang]
  const tr = (en: string, bn: string) => (lang === 'bn' ? bn : en)
  const kcal = 4 * (score.total_protein_g + score.carbs_g) + 9 * score.fat_g
  const g = tr('g', 'গ্রা')
  const rows: Array<[string, string]> = [
    [tr('Protein', 'প্রোটিন'), `${num(score.total_protein_g, lang, 1)} ${g}`],
    [tr('Carbohydrate', 'শর্করা'), `${num(score.carbs_g, lang, 1)} ${g}`],
    [tr('Fat', 'চর্বি'), `${num(score.fat_g, lang, 1)} ${g}`],
    [tr('Fibre', 'আঁশ'), `${num(score.fiber_g, lang, 1)} ${g}`],
    [tr('Energy', 'শক্তি'), `${num(kcal, lang)} kcal`],
    [tr('Iron', 'আয়রন'), `${num(score.iron_mg, lang, 1)} mg`],
    [tr('Zinc', 'জিংক'), `${num(score.zinc_mg, lang, 1)} mg`],
    [tr('Protein digestibility', 'প্রোটিন হজমযোগ্যতা'), `${num(score.weighted_digestibility * 100, lang)}%`],
    ['DIAAS', num(score.diaas_score, lang, 2)],
    ['PDCAAS', num(score.pdcaas_score, lang, 2)],
    [tr('Dry weight', 'শুকনো ওজন'), `${num(score.total_mass_g, lang, 1)} ${g}`],
  ]
  return (
    <Card className={className}>
      <CardHeader
        title={t.nutrients_title}
        subtitle={tr('Energy is estimated from protein, carbohydrate and fat.', 'শক্তি প্রোটিন, শর্করা ও চর্বি থেকে হিসাব করা।')}
      />
      <dl className="divide-y divide-line text-sm">
        {rows.map(([k, v]) => (
          <div key={k} className="flex items-center justify-between gap-4 py-2">
            <dt className="text-ink-2">{k}</dt>
            <dd className="font-medium text-ink tabular-nums">{v}</dd>
          </div>
        ))}
      </dl>
    </Card>
  )
}

function ParetoChart({
  lang,
  pareto,
  selectedId,
  onSelect,
  className,
}: {
  lang: Lang
  pareto: ParetoResponse | null
  selectedId: string | null
  onSelect: (pt: ParetoPoint) => void
  className?: string
}) {
  const t = COPY[lang]
  const c = chartColors(cssVar)
  const points = pareto?.points ?? []
  const activeId = points.some((p) => p.id === selectedId) ? selectedId : (pareto?.knee_point_id ?? null)
  const data = points.map((p) => ({ x: p.cost_bdt, y: p.co2e_g, point: p }))
  return (
    <Card className={cx('flex flex-col', className)}>
      <CardHeader
        title={t.pareto_title}
        hint={<Hint lang={lang} term="pareto" />}
        subtitle={t.pareto_sub}
        right={
          <Badge tone="neutral">
            {num(points.length, lang)} {lang === 'bn' ? 'টি রেসিপি' : 'recipes'}
          </Badge>
        }
      />
      <div className="min-h-60 w-full flex-1">
        <ResponsiveContainer width="100%" height="100%">
          <ScatterChart margin={{ top: 8, right: 12, bottom: 4, left: -8 }}>
            <CartesianGrid stroke={c.grid} strokeDasharray="3 3" />
            <XAxis
              type="number"
              dataKey="x"
              name="cost"
              stroke={c.axis}
              fontSize={11}
              tickLine={false}
              domain={['auto', 'auto']}
              tickFormatter={(v: number) => taka(v, lang, Number.isInteger(v) ? 0 : 1)}
            />
            <YAxis
              type="number"
              dataKey="y"
              name="co2"
              stroke={c.axis}
              fontSize={11}
              tickLine={false}
              domain={['auto', 'auto']}
              tickFormatter={(v: number) => `${num(v, lang, Number.isInteger(v) ? 0 : 1)} ${lang === 'bn' ? 'গ্রা' : 'g'}`}
            />
            <Tooltip
              cursor={{ strokeDasharray: '3 3', stroke: c.axis }}
              content={({ active, payload }) => {
                if (!active || !payload?.length) return null
                const pt = (payload[0].payload as { point: ParetoPoint }).point
                return (
                  <div className="rounded-xl border border-line bg-surface px-3 py-2 text-xs text-ink shadow-lg">
                    <div className="font-medium">{lang === 'bn' ? pt.label_bn : pt.label_en}</div>
                    <div className="text-ink-3 tabular-nums">
                      {taka(pt.cost_bdt, lang, 2)} · {num(pt.co2e_g, lang)} g CO₂e
                    </div>
                  </div>
                )
              }}
            />
            <Scatter
              data={data}
              isAnimationActive={false}
              onClick={(d: { point?: ParetoPoint }) => {
                if (d?.point) onSelect(d.point)
              }}
              shape={(props: unknown) => {
                const p = props as { cx: number; cy: number; payload: { point: ParetoPoint } }
                const sel = p.payload.point.id === activeId
                return (
                  <circle
                    cx={p.cx}
                    cy={p.cy}
                    r={sel ? 7 : 5}
                    fill={sel ? c.brand : c.surface}
                    stroke={c.brand}
                    strokeWidth={2}
                    style={{ cursor: 'pointer' }}
                  />
                )
              }}
            />
          </ScatterChart>
        </ResponsiveContainer>
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-4 text-xs text-ink-3">
        <span className="flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full bg-brand-solid" />
          {lang === 'bn' ? 'নির্বাচিত রেসিপি' : 'Selected recipe'}
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full border-2 border-brand" />
          {lang === 'bn' ? 'অন্যান্য সেরা রেসিপি' : 'Other optimal recipes'}
        </span>
      </div>
    </Card>
  )
}

function Comparison({
  lang,
  score,
  baselines,
  focus,
  wide = false,
  className,
}: {
  lang: Lang
  score: BlendScore
  baselines: BaselineComparisonItem[]
  focus: 'cost' | 'quality'
  /** Full-width card: list the rows in two columns. */
  wide?: boolean
  className?: string
}) {
  const t = COPY[lang]
  // Single plant foods are compared "on their own" against the mixed recipe.
  const MEATS = ['chicken_broiler', 'beef_boneless', 'egg_farm', 'fish_pangas_rohu']
  const label = (id: string, fallback: string) => {
    const name = foodName(id, lang, fallback)
    if (MEATS.includes(id)) return name
    return lang === 'bn' ? `শুধু ${name}` : `${name} alone`
  }
  const rows = [
    {
      id: 'recipe',
      name: lang === 'bn' ? 'এই রেসিপি' : 'This recipe',
      cost: score.cost_per_20g_protein_bdt,
      co2: score.co2e_per_20g_protein_g,
      quality: score.active_quality_score,
      mine: true,
    },
    ...baselines.map((b) => ({
      id: b.baseline_id,
      name: label(b.baseline_id, lang === 'bn' ? b.name_bn : b.name),
      cost: b.cost_bdt,
      co2: b.co2e_g,
      quality: b.quality_score,
      mine: false,
    })),
  ].sort((a, b) => (focus === 'cost' ? a.cost - b.cost : b.quality - a.quality))
  const max = Math.max(...rows.map((r) => (focus === 'cost' ? r.cost : r.quality)), 0.0001)

  return (
    <Card className={className}>
      <CardHeader title={t.baseline_title} subtitle={t.baseline_sub} />
      <ul className={wide ? 'gap-x-10 sm:columns-2' : 'space-y-3.5'}>
        {rows.map((r) => {
          const v = focus === 'cost' ? r.cost : r.quality
          return (
            <li key={r.id} className={wide ? 'mb-3.5 break-inside-avoid' : undefined}>
              <div className="flex items-baseline justify-between gap-3 text-sm">
                <span className={cx('flex items-center gap-1.5', r.mine ? 'font-semibold text-brand' : 'text-ink')}>
                  {!r.mine && (
                    <span className="text-sm leading-none" aria-hidden>
                      {FOOD_INFO[r.id]?.emoji}
                    </span>
                  )}
                  {r.name}
                </span>
                <span className={cx('tabular-nums', r.mine ? 'font-semibold text-brand' : 'font-medium text-ink')}>
                  {focus === 'cost' ? taka(r.cost, lang, 2) : num(r.quality, lang, 2)}
                </span>
              </div>
              <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-muted">
                <div
                  className={cx('h-full rounded-full', r.mine ? 'bg-brand-solid' : 'bg-line-strong')}
                  style={{ width: `${Math.max(3, (v / max) * 100)}%` }}
                />
              </div>
              <div className="mt-1 text-xs text-ink-3 tabular-nums">
                {focus === 'cost'
                  ? `${num(r.co2, lang)} g CO₂e · ${lang === 'bn' ? 'মান' : 'quality'} ${num(r.quality, lang, 2)}`
                  : `${taka(r.cost, lang, 2)} · ${num(r.co2, lang)} g CO₂e`}
              </div>
            </li>
          )
        })}
      </ul>
    </Card>
  )
}
