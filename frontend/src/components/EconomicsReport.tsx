import { useEffect, useState } from 'react'
import { Download, Factory, FileText, Printer, Store, Utensils } from 'lucide-react'
import { api } from '../api'
import { num, taka } from '../fmt'
import { COPY } from '../i18n'
import { Markdown } from './Markdown'
import { Badge, Card, CardHeader, EmptyState, NumberBadge, Skeleton, Stat, Tile, btn, cx } from './ui'
import type { EconomicsRequest, Lang, OptimizeResponse } from '../types'

interface Props {
  lang: Lang
  result: OptimizeResponse | null
  economicsReq: EconomicsRequest
  setEconomicsReq: (next: EconomicsRequest) => void
  onRecalculateEconomics: (next: EconomicsRequest) => void
}

function SliderTile({
  label,
  value,
  min,
  max,
  step,
  raw,
  onChange,
}: {
  label: string
  value: string
  min: number
  max: number
  step: number
  raw: number
  onChange: (v: number) => void
}) {
  return (
    <Tile>
      <div className="text-xs font-medium text-ink-3">{label}</div>
      <div className="mt-1 text-lg font-semibold text-ink tabular-nums">{value}</div>
      <input
        type="range"
        aria-label={label}
        min={min}
        max={max}
        step={step}
        value={raw}
        onChange={(e) => onChange(parseFloat(e.target.value))}
        className="mt-2 w-full accent-brand"
      />
    </Tile>
  )
}

export function EconomicsReport({ lang, result, economicsReq, setEconomicsReq, onRecalculateEconomics }: Props) {
  const t = COPY[lang]
  const tr = (en: string, bn: string) => (lang === 'bn' ? bn : en)
  const econ = result?.economics
  const score = result?.score
  const [markdown, setMarkdown] = useState('')
  const [loadingMd, setLoadingMd] = useState(false)

  useEffect(() => {
    if (!score || !result?.grams_by_id) return
    let cancelled = false
    setLoadingMd(true)
    api
      .reportMarkdown({
        product_name: lang === 'bn' ? 'সম্পূর্ণা প্রোটিন মিশ্রণ' : 'Sampurna Protein Blend',
        product_format: 'Dry mix',
        target_customer: 'Households and factory canteens in Bangladesh',
        grams_by_id: result.grams_by_id,
        standard: score.standard,
        price_tier: score.price_tier,
        price_overrides: {},
        economics: economicsReq,
      })
      .then((res) => {
        if (!cancelled) setMarkdown(res.markdown)
      })
      .finally(() => {
        if (!cancelled) setLoadingMd(false)
      })
    return () => {
      cancelled = true
    }
  }, [score, result?.grams_by_id, economicsReq, lang])

  const update = (patch: Partial<EconomicsRequest>) => {
    const next = { ...economicsReq, ...patch }
    setEconomicsReq(next)
    onRecalculateEconomics(next)
  }

  /** Print only the report card (see `body.print-report` in index.css). */
  const printReport = () => {
    const body = document.body
    const done = () => {
      body.classList.remove('print-report')
      window.removeEventListener('afterprint', done)
    }
    body.classList.add('print-report')
    window.addEventListener('afterprint', done)
    window.print()
  }

  const downloadMd = () => {
    const blob = new Blob([markdown], { type: 'text/markdown;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = 'sampurna-impact-report.md'
    a.click()
    URL.revokeObjectURL(url)
  }

  if (!result) return (
      <div className="grid gap-6 lg:grid-cols-2">
        <Skeleton className="h-80" />
        <Skeleton className="h-80" />
      </div>
  )
  if (!econ || !score) {
    return (
      <EmptyState icon={Utensils}>
        {tr('Create a recipe on the “Product & cost” page first.', 'প্রথমে “পণ্য ও খরচ” পাতায় একটি রেসিপি তৈরি করুন।')}
      </EmptyState>
    )
  }

  const perKg = tr('/kg', '/কেজি')
  const yearlySavings =
    lang === 'bn'
      ? `${taka(econ.annual_bdt_saved_vs_chicken / 10_000_000, lang, 2)} কোটি`
      : `${taka(econ.annual_bdt_saved_vs_chicken / 1_000_000, lang, 1)}M`

  const channels = [
    {
      en: 'Ready-mix for canteens and food programmes',
      bn: 'ক্যান্টিন ও খাদ্য কর্মসূচির জন্য রেডি-মিক্স',
      who_en: 'Garment-factory canteens, NGOs, school meals',
      who_bn: 'গার্মেন্টস ক্যান্টিন, এনজিও, স্কুলের খাবার',
      price_en: `${taka(economicsReq.wholesale_price_bdt_per_kg, lang)}/kg · ${num(econ.gross_margin_pct, lang)}% margin`,
      price_bn: `${taka(economicsReq.wholesale_price_bdt_per_kg, lang)}/কেজি · ${num(econ.gross_margin_pct, lang)}% মার্জিন`,
    },
    {
      en: 'Recipe software for food companies',
      bn: 'খাদ্য কোম্পানির জন্য রেসিপি সফটওয়্যার',
      who_en: 'Food manufacturers and plant-protein start-ups',
      who_bn: 'খাদ্য প্রস্তুতকারক ও উদ্ভিজ্জ প্রোটিন স্টার্টআপ',
      price_en: `${taka(75000, lang)}/month`,
      price_bn: `${taka(75000, lang)}/মাস`,
    },
    {
      en: 'Licensing recipes for export',
      bn: 'রপ্তানির জন্য রেসিপি লাইসেন্স',
      who_en: 'Middle East, South-East Asia and Bangladeshis abroad',
      who_bn: 'মধ্যপ্রাচ্য, দক্ষিণ-পূর্ব এশিয়া ও প্রবাসী বাংলাদেশি',
      price_en: 'Licence fee + 3–5% royalty',
      price_bn: 'লাইসেন্স ফি + ৩–৫% রয়্যালটি',
    },
  ]

  return (
    <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12">
      <div className="space-y-6 lg:col-span-6">
        <Card>
          <CardHeader icon={Factory} title={t.econ_title} subtitle={tr('Move the sliders — results update instantly.', 'স্লাইডার সরান — ফলাফল সঙ্গে সঙ্গে বদলাবে।')} />
          <div className="mb-6 grid grid-cols-1 gap-3 sm:grid-cols-3">
            <SliderTile
              label={tr('Meals per day', 'দিনে খাবার')}
              value={num(economicsReq.daily_servings, lang)}
              min={1000}
              max={50000}
              step={1000}
              raw={economicsReq.daily_servings}
              onChange={(v) => update({ daily_servings: v })}
            />
            <SliderTile
              label={tr('Processing & packing', 'প্রক্রিয়াকরণ ও প্যাকিং')}
              value={`${taka(economicsReq.processing_packaging_bdt_per_kg, lang)}${perKg}`}
              min={5}
              max={60}
              step={1}
              raw={economicsReq.processing_packaging_bdt_per_kg}
              onChange={(v) => update({ processing_packaging_bdt_per_kg: v })}
            />
            <SliderTile
              label={tr('Wholesale price', 'পাইকারি দাম')}
              value={`${taka(economicsReq.wholesale_price_bdt_per_kg, lang)}${perKg}`}
              min={160}
              max={450}
              step={5}
              raw={economicsReq.wholesale_price_bdt_per_kg}
              onChange={(v) => update({ wholesale_price_bdt_per_kg: v })}
            />
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <Stat
              label={tr('1,000 kg batch cost', '১,০০০ কেজি ব্যাচের খরচ')}
              value={taka(econ.batch_total_cost_bdt, lang)}
              footer={
                <Badge tone={econ.gross_margin_pct >= 0 ? 'brand' : 'danger'}>
                  {num(econ.gross_margin_pct, lang, 1)}% {tr('margin', 'মার্জিন')}
                </Badge>
              }
            />
            <Stat
              label={tr('Saved per year', 'বছরে সাশ্রয়')}
              value={yearlySavings}
              footer={
                <span className="text-xs text-ink-3">
                  {tr('vs chicken', 'মুরগির তুলনায়')} · {num(economicsReq.daily_servings, lang)} ×{' '}
                  {num(economicsReq.operating_days_per_year, lang)} {tr('days', 'দিন')}
                </span>
              }
            />
            <Stat
              label={tr('CO₂ cut per year', 'বছরে CO₂ কমবে')}
              value={`${num(econ.annual_co2e_avoided_tonnes_vs_chicken, lang)} t`}
              footer={
                <span className="text-xs text-ink-3">
                  ≈ {num(econ.equivalent_cars_removed, lang)} {tr('cars off the road', 'টি গাড়ির সমান')}
                </span>
              }
            />
          </div>
        </Card>

        <Card>
          <CardHeader icon={Store} title={tr('Who it is for', 'কারা ব্যবহার করবে')} />
          <ol className="space-y-4">
            {channels.map((c, i) => (
              <li key={c.en} className="flex gap-3">
                <NumberBadge n={i + 1} lang={lang} tone="soft" />
                <div className="flex min-w-0 flex-1 flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
                  <div>
                    <div className="text-sm leading-6 font-medium text-ink">{tr(c.en, c.bn)}</div>
                    <div className="text-xs text-ink-3">{tr(c.who_en, c.who_bn)}</div>
                  </div>
                  <div className="text-sm font-medium whitespace-nowrap text-brand">{tr(c.price_en, c.price_bn)}</div>
                </div>
              </li>
            ))}
          </ol>
        </Card>
      </div>

      <div className="lg:col-span-6">
        <Card className="print-area">
          <CardHeader
            icon={FileText}
            title={t.report_title}
            right={
              <div className="no-print flex items-center gap-2">
                <button type="button" onClick={printReport} disabled={!markdown} className={btn.secondary}>
                  <Printer className="h-3.5 w-3.5" />
                  {t.print_pdf}
                </button>
                <button type="button" onClick={downloadMd} disabled={!markdown} className={cx(btn.primary, 'py-1.5 text-xs')}>
                  <Download className="h-3.5 w-3.5" />
                  {t.download_md}
                </button>
              </div>
            }
          />
          <div className="print-expand max-h-[720px] overflow-auto rounded-xl border border-line bg-canvas p-5">
            {loadingMd && !markdown ? (
              <p className="text-sm text-ink-3">{tr('Preparing the report…', 'রিপোর্ট তৈরি হচ্ছে…')}</p>
            ) : (
              <Markdown text={markdown} />
            )}
          </div>
        </Card>
      </div>
    </div>
  )
}
