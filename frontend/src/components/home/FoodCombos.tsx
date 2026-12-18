import { useEffect, useState } from 'react'
import { ArrowRight, ChevronDown, Info, Plus, X } from 'lucide-react'
import { api, community, type PriceMeta } from '../../api'
import { num, taka } from '../../fmt'
import { foodName } from '../../foods'
import { ALLERGEN_OPTIONS } from '../../i18n'
import type { Combo, ComboItem, ComboLabel, CombosResponse, Lang, PriceTier, QualityBand, Section } from '../../types'
import { Hint } from '../Hint'
import { Badge, Card, Chip, Segmented, Skeleton, btn, cx, table } from '../ui'

/** Adult daily reference values used for the "% of daily need" column (same as the planner). */
const ADULT = { kcal: 2200, iron: 14, zinc: 10, fibre: 30, protein: 50 }

const BAND_STYLE: Record<QualityBand, { bar: string; tone: 'brand' | 'teal' | 'warn' }> = {
  excellent: { bar: 'bg-brand-solid', tone: 'brand' },
  good: { bar: 'bg-teal', tone: 'teal' },
  low: { bar: 'bg-warn', tone: 'warn' },
}

export function bandLabel(band: QualityBand, lang: Lang) {
  const t = {
    excellent: ['Complete protein', 'সম্পূর্ণ প্রোটিন'],
    good: ['Good quality', 'ভালো মান'],
    low: ['Low on its own', 'একা যথেষ্ট নয়'],
  }[band]
  return lang === 'bn' ? t[1] : t[0]
}

/**
 * Affordable local food combinations with transparent nutrition. Each card shows the
 * dish, its cost, how each food scores alone versus together, the add-on that makes it
 * complete, a full nutrition label and where every number comes from.
 */
export function FoodCombos({ lang, onNavigate }: { lang: Lang; onNavigate: (s: Section) => void }) {
  const tr = (en: string, bn: string) => (lang === 'bn' ? bn : en)
  const [tier, setTier] = useState<PriceTier>('open_market')
  const [avoid, setAvoid] = useState<string[]>([])
  const [data, setData] = useState<CombosResponse | null>(null)
  const [error, setError] = useState(false)
  const [meta, setMeta] = useState<PriceMeta | null>(null)

  useEffect(() => {
    community.priceMeta().then(setMeta).catch(() => undefined)
  }, [])
  useEffect(() => {
    let live = true
    api
      .combos(tier, avoid)
      .then((d) => live && (setData(d), setError(false)))
      .catch(() => live && setError(true))
    return () => {
      live = false
    }
  }, [tier, avoid])

  return (
    <div className="space-y-6">
      {/* How to read the cards */}
      <Card tone="brand">
        <div className="flex items-start gap-3">
          <Info className="mt-0.5 h-5 w-5 shrink-0 text-brand" />
          <div className="text-sm text-ink-2">
            <p>
              {tr(
                'Every card is one serving with 20 g of protein — about one adult meal. Weights are dry, before cooking.',
                'প্রতিটি কার্ড এক পরিবেশন, যাতে ২০ গ্রাম প্রোটিন — একজন প্রাপ্তবয়স্কের প্রায় এক বেলা। ওজন শুকনো, রান্নার আগের।'
              )}
            </p>
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <span className="text-xs text-ink-3">{tr('Protein quality:', 'প্রোটিনের মান:')}</span>
              <Badge tone="brand">{tr('100%+ complete', '১০০%+ সম্পূর্ণ')}</Badge>
              <Badge tone="teal">{tr('75–99% good', '৭৫–৯৯% ভালো')}</Badge>
              <Badge tone="warn">{tr('below 75% low', '৭৫%-এর কম')}</Badge>
              <Hint lang={lang} term="combo_quality" />
            </div>
          </div>
        </div>
      </Card>

      {/* Filters */}
      <div className="flex flex-wrap items-end gap-x-6 gap-y-3">
        <div className="w-60">
          <div className="mb-1.5 text-xs font-medium text-ink-2">
            {tr('Prices', 'দাম')}
            <Hint lang={lang} term="price_tier" />
          </div>
          <Segmented
            value={tier}
            options={[
              ['open_market', tr('Shop prices', 'দোকানের দাম')],
              ['tcb_subsidized', tr('TCB prices', 'TCB দাম')],
            ]}
            onChange={setTier}
          />
        </div>
        <div>
          <div className="mb-1.5 text-xs font-medium text-ink-2">{tr('Leave out', 'বাদ দিন')}</div>
          <div className="flex flex-wrap gap-2">
            {[...ALLERGEN_OPTIONS, { id: 'egg', bn: 'ডিম', en: 'Egg' }].map((a) => {
              const on = avoid.includes(a.id)
              return (
                <Chip
                  key={a.id}
                  active={on}
                  activeTone="danger"
                  onClick={() => setAvoid(on ? avoid.filter((x) => x !== a.id) : [...avoid, a.id])}
                >
                  {on && <X className="h-3 w-3" />}
                  {a[lang]}
                </Chip>
              )
            })}
          </div>
        </div>
      </div>

      {error && (
        <Card tone="warn">
          <p className="text-sm text-warn-ink">{tr('Could not reach the calculator.', 'হিসাব সার্ভারে পৌঁছানো যায়নি।')}</p>
        </Card>
      )}

      {!data && !error ? (
        <div className="grid gap-5 lg:grid-cols-2">
          {[0, 1, 2, 3].map((i) => (
            <Skeleton key={i} className="h-80" />
          ))}
        </div>
      ) : (
        data && (
          <div className="grid items-start gap-5 lg:grid-cols-2">
            {data.combos.map((c) => (
              <ComboCard key={c.id} combo={c} lang={lang} />
            ))}
          </div>
        )
      )}

      {data && (
        <Card>
          <div className="text-sm font-semibold text-ink">{tr('For comparison: 20 g protein from animal foods', 'তুলনা: প্রাণিজ খাবার থেকে ২০ গ্রাম প্রোটিন')}</div>
          <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
            {data.animal.map((a) => (
              <div key={a.id} className="rounded-xl border border-line bg-canvas p-3">
                <div className="text-xs text-ink-3">{foodName(a.id, lang, a.name)}</div>
                <div className="mt-0.5 text-lg font-semibold text-ink tabular-nums">{taka(a.cost_bdt, lang, 2)}</div>
                <div className="text-xs text-ink-3 tabular-nums">
                  {num(a.grams, lang)} {tr('g', 'গ্রাম')}
                </div>
              </div>
            ))}
          </div>
        </Card>
      )}

      <div className="flex flex-col gap-3 text-xs text-ink-3 sm:flex-row sm:items-center sm:justify-between">
        <p>
          {meta?.updated &&
            tr(
              `Prices checked ${new Date(meta.updated).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })} (${meta.source}).`,
              `দাম যাচাই: ${new Date(meta.updated).toLocaleDateString('bn-BD', { day: 'numeric', month: 'long', year: 'numeric' })}।`
            )}{' '}
          <button type="button" className={btn.link} onClick={() => onNavigate('trust')}>
            {tr('Where the numbers come from', 'সংখ্যাগুলো কোথা থেকে আসে')}
          </button>
        </p>
        <button type="button" className={cx(btn.primary, 'h-11')} onClick={() => onNavigate('advisor')}>
          {tr('Make a weekly menu for my family', 'আমার পরিবারের সাপ্তাহিক মেনু বানান')}
          <ArrowRight className="h-4 w-4" />
        </button>
      </div>
    </div>
  )
}

function QualityBar({ pct, band, label, lang, strong }: { pct: number; band: QualityBand; label: string; lang: Lang; strong?: boolean }) {
  return (
    <div>
      <div className={cx('flex items-baseline justify-between gap-2', strong ? 'text-sm' : 'text-xs')}>
        <span className={strong ? 'font-semibold text-ink' : 'text-ink-2'}>{label}</span>
        <span className={cx('tabular-nums', strong ? 'font-semibold text-ink' : 'text-ink-2')}>{num(pct, lang)}%</span>
      </div>
      <div className={cx('relative mt-1 w-full overflow-hidden rounded-full bg-muted', strong ? 'h-2.5' : 'h-1.5')}>
        <div className={cx('h-full rounded-full', BAND_STYLE[band].bar)} style={{ width: `${Math.max(3, Math.min(100, pct))}%` }} />
      </div>
    </div>
  )
}

function ComboCard({ combo: c, lang }: { combo: Combo; lang: Lang }) {
  const tr = (en: string, bn: string) => (lang === 'bn' ? bn : en)
  const g = tr('g', 'গ্রাম')
  const nameOf = (i: { id: string; name: string }) => foodName(i.id, lang, i.name)
  const [open, setOpen] = useState(false)
  const b = c.booster

  return (
    <Card className="flex flex-col">
      <div className="flex items-start gap-3">
        <span className="text-3xl leading-none" aria-hidden>
          {c.emoji}
        </span>
        <div className="min-w-0 flex-1">
          <h3 className="text-lg font-semibold text-ink">{tr(c.dish_en, c.dish_bn)}</h3>
          <p className="mt-0.5 text-sm text-ink-2">
            {c.items.map((i) => `${nameOf(i)} ${num(i.grams, lang)} ${g}`).join(' + ')}
          </p>
        </div>
        <div className="shrink-0 text-right">
          <div className="text-2xl font-bold text-brand tabular-nums">{taka(c.label.cost_bdt, lang, 2)}</div>
          <div className="text-[11px] text-ink-3">{tr('per serving', 'প্রতি পরিবেশন')}</div>
        </div>
      </div>

      <div className="mt-4 space-y-2.5 rounded-xl bg-canvas p-3.5">
        <QualityBar strong pct={c.quality.pct} band={c.quality.band} label={tr('Together', 'একসাথে')} lang={lang} />
        {c.alone.map((a) => (
          <QualityBar
            key={a.id}
            pct={a.pct}
            band={a.band}
            label={`${foodName(a.id, lang, a.id)} ${tr('alone', 'একা')}`}
            lang={lang}
          />
        ))}
        <div className="pt-1">
          <Badge tone={BAND_STYLE[c.quality.band].tone}>{bandLabel(c.quality.band, lang)}</Badge>
        </div>
      </div>

      <p className="mt-3 text-sm text-ink-2">{tr(c.why_en, c.why_bn)}</p>

      {b && (
        <div className="mt-3 flex items-start gap-2.5 rounded-xl border border-brand/30 bg-brand-soft/60 p-3 text-sm text-ink-2">
          <Plus className="mt-0.5 h-4 w-4 shrink-0 text-brand" />
          <span>
            <strong className="font-semibold text-ink">{tr('Make it complete: ', 'সম্পূর্ণ করতে: ')}</strong>
            {b.eggs != null
              ? b.eggs >= 0.75
                ? tr('add about 1 egg per serving and use a little less of the rest', 'প্রতি পরিবেশনে প্রায় ১টি ডিম যোগ করুন, বাকিগুলো একটু কম দিন')
                : tr(
                    `add 1 egg for every ${num(Math.max(2, Math.round(1 / b.eggs)), lang)} servings and use a little less of the rest`,
                    `প্রতি ${num(Math.max(2, Math.round(1 / b.eggs)), lang)} জনের জন্য ১টি ডিম যোগ করুন, বাকিগুলো একটু কম দিন`
                  )
              : tr(
                  `mix in ${num(b.grams, lang)} g ${nameOf(b)} and use a little less of the rest`,
                  `${num(b.grams, lang)} গ্রাম ${nameOf(b)} মেশান, বাকিগুলো একটু কম দিন`
                )}
            {' → '}
            <span className="font-semibold text-brand">{num(b.quality.pct, lang)}%</span>,{' '}
            {tr('cost', 'খরচ')} <span className="font-semibold text-ink tabular-nums">{taka(b.cost_bdt, lang, 2)}</span>
            {b.cost_bdt < c.label.cost_bdt && <span className="text-brand"> {tr('(cheaper!)', '(আরও সস্তা!)')}</span>}
          </span>
        </div>
      )}

      {c.saving_vs_chicken_pct != null && c.saving_vs_chicken_pct > 0 && (
        <p className="mt-3 text-xs text-ink-3">
          {tr(
            `Chicken for the same protein: ${taka(c.chicken_cost_bdt, lang, 2)} — this costs ${num(c.saving_vs_chicken_pct, lang)}% less.`,
            `একই প্রোটিন মুরগিতে: ${taka(c.chicken_cost_bdt, lang, 2)} — এতে খরচ ${num(c.saving_vs_chicken_pct, lang)}% কম।`
          )}
        </p>
      )}
      {c.allergens.length > 0 && (
        <p className="mt-1 text-xs text-warn-ink">
          {tr('Contains', 'রয়েছে')}: {c.allergens.map((a) => ALLERGEN_OPTIONS.find((x) => x.id === a)?.[lang] ?? a).join(', ')}
        </p>
      )}

      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
        className="mt-4 flex items-center gap-1.5 self-start text-sm font-semibold text-brand"
      >
        {tr('Nutrition facts & sources', 'পুষ্টি তথ্য ও উৎস')}
        <ChevronDown className={cx('h-4 w-4 transition', open && 'rotate-180')} />
      </button>
      {open && <NutritionFacts lang={lang} label={c.label} items={c.items} limiting={tr(c.quality.limiting_en, c.quality.limiting_bn)} />}
    </Card>
  )
}

/** A nutrition-facts panel: every value per serving, % of an adult's daily need, and its source. */
export function NutritionFacts({
  lang,
  label,
  items,
  limiting,
}: {
  lang: Lang
  label: ComboLabel
  items: ComboItem[]
  limiting: string
}) {
  const tr = (en: string, bn: string) => (lang === 'bn' ? bn : en)
  const n = (v: number, d = 0) => num(v, lang, d)
  const pct = (v: number, ref: number) => `${n((v / ref) * 100)}%`
  const rows: Array<[string, string, string]> = [
    [tr('Energy', 'শক্তি'), `${n(label.kcal)} kcal`, pct(label.kcal, ADULT.kcal)],
    [tr('Protein', 'প্রোটিন'), `${n(label.protein_g, 1)} ${tr('g', 'গ্রা')}`, pct(label.protein_g, ADULT.protein)],
    [tr('Carbohydrate', 'শর্করা'), `${n(label.carbs_g, 1)} ${tr('g', 'গ্রা')}`, '—'],
    [tr('Fat', 'চর্বি'), `${n(label.fat_g, 1)} ${tr('g', 'গ্রা')}`, '—'],
    [tr('Fibre', 'আঁশ'), `${n(label.fibre_g, 1)} ${tr('g', 'গ্রা')}`, pct(label.fibre_g, ADULT.fibre)],
    [tr('Iron', 'আয়রন'), `${n(label.iron_mg, 1)} mg`, pct(label.iron_mg, ADULT.iron)],
    [tr('Zinc', 'জিংক'), `${n(label.zinc_mg, 1)} mg`, pct(label.zinc_mg, ADULT.zinc)],
  ]
  return (
    <div className="mt-3 space-y-4">
      <div className="rounded-xl border-2 border-ink/80 p-3">
        <div className="border-b-4 border-ink/80 pb-1 text-base font-bold text-ink">{tr('Nutrition facts', 'পুষ্টি তথ্য')}</div>
        <div className="flex justify-between border-b border-line py-1.5 text-sm text-ink-2">
          <span>{tr('Serving (dry weight)', 'পরিবেশন (শুকনো ওজন)')}</span>
          <span className="font-semibold text-ink tabular-nums">
            {n(label.mass_g)} {tr('g', 'গ্রাম')}
          </span>
        </div>
        <div className="flex justify-between py-1 text-[11px] font-semibold text-ink-3">
          <span />
          <span>{tr('% of adult daily need', 'প্রাপ্তবয়স্কের দৈনিক চাহিদার %')}</span>
        </div>
        {rows.map(([k, v, p]) => (
          <div key={k} className="flex justify-between border-t border-line py-1.5 text-sm">
            <span className="text-ink-2">
              {k} <span className="font-semibold text-ink tabular-nums">{v}</span>
            </span>
            <span className="text-ink-2 tabular-nums">{p}</span>
          </div>
        ))}
        <div className="flex justify-between border-t-4 border-ink/80 pt-1.5 text-xs text-ink-3">
          <span>{tr('Weakest building block', 'সবচেয়ে কম উপাদান')}</span>
          <span>{limiting}</span>
        </div>
        <div className="flex justify-between text-xs text-ink-3">
          <span>{tr('Climate footprint', 'কার্বন ফুটপ্রিন্ট')}</span>
          <span className="tabular-nums">{n(label.co2e_g)} g CO₂e</span>
        </div>
      </div>

      <div className={table.wrap}>
        <table className={table.table}>
          <thead>
            <tr className={table.headRow}>
              <th className={table.th}>{tr('Food', 'খাবার')}</th>
              <th className={cx(table.th, 'text-right')}>{tr('Price/kg', 'দাম/কেজি')}</th>
              <th className={table.th}>{tr('Source', 'উৎস')}</th>
            </tr>
          </thead>
          <tbody className={table.body}>
            {items.map((i) => (
              <tr key={i.id}>
                <td className={cx(table.td, 'font-medium text-ink')}>
                  {foodName(i.id, lang, i.name)}
                  <div className="mt-0.5">
                    {i.verified ? (
                      <Badge size="sm">{tr('Verified', 'যাচাইকৃত')}</Badge>
                    ) : (
                      <Badge size="sm" tone="warn">
                        {tr('Estimate', 'আনুমানিক')}
                      </Badge>
                    )}
                  </div>
                </td>
                <td className={cx(table.td, 'text-right tabular-nums')}>{taka(i.price_bdt_per_kg, lang)}</td>
                <td className={cx(table.td, 'text-ink-3')}>
                  <div>{i.source_nutrition}</div>
                  <div>{i.source_price}</div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}
