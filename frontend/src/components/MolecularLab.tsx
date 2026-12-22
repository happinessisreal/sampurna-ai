import { useState } from 'react'
import { Camera, ChevronDown, ExternalLink, FlaskConical, Layers, Loader2, Sparkles, Upload, Utensils } from 'lucide-react'
import { api } from '../api'
import { num } from '../fmt'
import { COPY } from '../i18n'
import { Badge, Card, CardHeader, EmptyState, Skeleton, Stat, btn, cx } from './ui'
import type { Lang, OptimizeResponse, VisionInspectResponse } from '../types'

interface Props {
  lang: Lang
  result: OptimizeResponse | null
}

export function MolecularLab({ lang, result }: Props) {
  const t = COPY[lang]
  const tr = (en: string, bn: string) => (lang === 'bn' ? bn : en)
  const sensory = result?.sensory
  const score = result?.score

  const [vision, setVision] = useState<VisionInspectResponse | null>(null)
  const [visionLoading, setVisionLoading] = useState(false)
  const [visionError, setVisionError] = useState(false)

  const runVision = async (sample: 'keema_prototype' | 'khichuri_prototype', file?: File | null) => {
    setVisionLoading(true)
    setVisionError(false)
    try {
      const ctx = score ? score.items.map((i) => `${i.name} (${i.grams}g)`).join(', ') : 'Sampurna plant protein blend'
      setVision(await api.inspectVision(sample, ctx, file))
    } catch {
      setVisionError(true)
    } finally {
      setVisionLoading(false)
    }
  }

  if (!result) return (
      <div className="grid gap-6 lg:grid-cols-2">
        <Skeleton className="h-80" />
        <Skeleton className="h-80" />
      </div>
  )
  if (!sensory) {
    return (
      <EmptyState icon={Utensils}>
        {tr('Create a recipe on the “Product & cost” page first.', 'প্রথমে “পণ্য ও খরচ” পাতায় একটি রেসিপি তৈরি করুন।')}
      </EmptyState>
    )
  }

  const traits = [
    { en: 'Juiciness (holds water)', bn: 'রসালো ভাব (পানি ধরে রাখা)', val: sensory.functional_traits.water_holding },
    { en: 'Binding (holds together)', bn: 'একসাথে ধরে রাখা', val: sensory.functional_traits.emulsification },
    { en: 'Firmness when cooked', bn: 'রান্নার পর দৃঢ়তা', val: sensory.functional_traits.gelation },
    { en: 'Meat-like stringiness', bn: 'মাংসের মতো আঁশ', val: sensory.functional_traits.fibrous_anisotropy },
  ]
  const beanyOk = sensory.beany_off_note_risk_pct < 30
  // Plain-language advice from the same numbers; the model's technical notes stay below.
  const plainTips: Array<[string, string]> = [
    beanyOk
      ? ['The beany taste is already low — no extra step needed.', 'শিমের মতো গন্ধ এমনিতেই কম — বাড়তি কিছু লাগবে না।']
      : [
          'Remove the beany taste: dip soya in hot water (about 85 °C) for 2–3 minutes, or dry-roast it before grinding.',
          'শিমের গন্ধ দূর করতে: সয়া গরম পানিতে (প্রায় ৮৫°C) ২–৩ মিনিট ডুবিয়ে রাখুন, বা গুঁড়ো করার আগে শুকনো ভেজে নিন।',
        ],
    sensory.umami_synergy_score < 55
      ? ['For a meatier, savoury taste, add a little dried mushroom or tomato.', 'মাংসের মতো স্বাদের জন্য সামান্য শুকনো মাশরুম বা টমেটো দিন।']
      : ['It already tastes savoury and rich.', 'স্বাদ এমনিতেই মজাদার ও ভরপুর।'],
    sensory.maillard_browning_potential < 60
      ? ['Brown it well in a hot pan — browning makes it taste more like meat.', 'গরম কড়াইতে ভালো করে বাদামি করে ভাজুন — এতে মাংসের মতো স্বাদ আসে।']
      : ['It browns nicely when fried, like minced meat.', 'ভাজলে কিমার মতো সুন্দর বাদামি হয়।'],
    sensory.functional_traits.fibrous_anisotropy >= 55
      ? ['Chewy enough for keema or patties without any binder.', 'বাইন্ডার ছাড়াই কিমা বা প্যাটির মতো চিবানোর ভাব আছে।']
      : ['For a meatier chew, use more soya chunks.', 'আরও মাংসের মতো চিবানোর জন্য সয়াবিন বড়ি বাড়ান।'],
  ]

  return (
    <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12">
      <div className="space-y-6 lg:col-span-7">
        <Card>
          <CardHeader icon={FlaskConical} title={t.mol_title} right={<Badge tone="neutral">{t.model_badge}</Badge>} />
          <div className="mb-6 grid grid-cols-1 gap-3 sm:grid-cols-3">
            <Stat
              tone={beanyOk ? 'good' : 'bad'}
              label={tr('Beany taste risk', 'ডালের কাঁচা গন্ধের ঝুঁকি')}
              value={`${num(sensory.beany_off_note_risk_pct, lang)}%`}
              footer={
                <span className="text-xs text-ink-3">
                  {beanyOk
                    ? tr('Well hidden by savoury flavours', 'সুস্বাদু স্বাদে ঢাকা পড়ে')
                    : tr('Blanch at 85°C before cooking', 'রান্নার আগে ৮৫°C-এ ভাপ দিন')}
                </span>
              }
            />
            <Stat
              label={tr('Savoury (umami) taste', 'সুস্বাদু (উমামি) স্বাদ')}
              value={`${num(sensory.umami_synergy_score, lang)} / ${num(100, lang)}`}
              footer={<span className="text-xs text-ink-3">{tr('From mushroom & dal', 'মাশরুম ও ডাল থেকে')}</span>}
            />
            <Stat
              label={tr('Browning when cooked', 'রান্নায় বাদামি রং')}
              value={`${num(sensory.maillard_browning_potential, lang)} / ${num(100, lang)}`}
              footer={<span className="text-xs text-ink-3">{tr('Above 140°C', '১৪০°C-এর উপরে')}</span>}
            />
          </div>

          <h4 className="mb-3 text-sm font-semibold text-ink">{tr('Key flavour compounds', 'প্রধান স্বাদ-যৌগ')}</h4>
          <ul className="divide-y divide-line">
            {sensory.detected_molecules.slice(0, 6).map((mol) => {
              const offNote = mol.role === 'beany_off_note'
              return (
                <li key={mol.key} className="py-3.5 first:pt-0 last:pb-0">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className={cx('h-2 w-2 rounded-full', offNote ? 'bg-danger-solid' : 'bg-brand-solid')} />
                      <span className="text-sm font-medium text-ink">{lang === 'bn' ? mol.name_bn : mol.name}</span>
                      <span className="font-code text-xs text-ink-3">{mol.formula}</span>
                    </div>
                    <a
                      href={mol.pubchem_url}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 text-xs font-medium text-brand hover:underline"
                    >
                      PubChem
                      <ExternalLink className="h-3 w-3" />
                    </a>
                  </div>
                  <p className="mt-1 text-sm text-ink-2">{lang === 'bn' ? mol.sensory_note_bn : mol.sensory_note}</p>
                  <p className="mt-1 text-xs text-ink-3">
                    {tr('Found in', 'পাওয়া যায়')}: {mol.source_ingredients.map((n) => (lang === 'bn' && score?.items.find((i) => i.name.startsWith(n))?.name_bn.split(' (')[0]) || n).join(', ')}
                  </p>
                </li>
              )
            })}
          </ul>
        </Card>
      </div>

      <div className="space-y-6 lg:col-span-5">
        <Card>
          <CardHeader icon={Layers} title={tr('Texture', 'গঠন')} right={<Badge tone="neutral">{t.model_badge}</Badge>} />
          <div className="space-y-4">
            {traits.map((tr_) => (
              <div key={tr_.en}>
                <div className="flex items-center justify-between text-sm">
                  <span className="text-ink-2">{lang === 'bn' ? tr_.bn : tr_.en}</span>
                  <span className="font-medium text-ink tabular-nums">{num(tr_.val, lang)}%</span>
                </div>
                <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-muted">
                  <div className="h-full rounded-full bg-brand-solid" style={{ width: `${Math.min(100, tr_.val)}%` }} />
                </div>
              </div>
            ))}
          </div>
          <div className="mt-6 border-t border-line pt-5">
            <h4 className="mb-3 text-sm font-semibold text-ink">{tr('Tips', 'পরামর্শ')}</h4>
            <ul className="space-y-2 text-sm text-ink-2">
              {plainTips.map(([en, bn]) => (
                <li key={en} className="flex gap-2">
                  <span className="mt-2 h-1 w-1 shrink-0 rounded-full bg-brand" />
                  <span>{tr(en, bn)}</span>
                </li>
              ))}
            </ul>
            <details className="group mt-4">
              <summary className="flex w-fit cursor-pointer list-none items-center gap-1 text-xs font-medium text-ink-3 hover:text-ink [&::-webkit-details-marker]:hidden">
                {tr('Technical details', 'কারিগরি বিস্তারিত')}
                <ChevronDown className="h-3.5 w-3.5 transition group-open:rotate-180" />
              </summary>
            <ul className="mt-3 space-y-2 text-xs text-ink-3">
              {[
                ...(lang === 'bn' ? sensory.flavor_bridges_bn : sensory.flavor_bridges_en),
                ...(lang === 'bn' ? sensory.process_mitigations_bn : sensory.process_mitigations_en),
              ].map((tip, i) => (
                <li key={i} className="flex gap-2">
                  <span className="mt-1.5 h-1 w-1 shrink-0 rounded-full bg-ink-3" />
                  <span>{tip}</span>
                </li>
              ))}
            </ul>
            </details>
          </div>
        </Card>

        <Card>
          <CardHeader
            icon={Camera}
            title={t.vision_title}
            subtitle={tr('Upload a photo of a cooked sample, or try an example.', 'রান্না করা নমুনার ছবি দিন, বা একটি উদাহরণ দেখুন।')}
            right={<Badge tone="warn">{t.hypo_badge}</Badge>}
          />
          <div className="flex flex-wrap gap-2">
            <label className={cx(btn.primary, 'cursor-pointer py-1.5 text-xs')}>
              <Upload className="h-3.5 w-3.5" />
              {tr('Upload photo', 'ছবি দিন')}
              <input
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0]
                  if (file) runVision('keema_prototype', file)
                }}
              />
            </label>
            <button type="button" className={btn.secondary} onClick={() => runVision('keema_prototype')}>
              {tr('Example: keema', 'উদাহরণ: কিমা')}
            </button>
            <button type="button" className={btn.secondary} onClick={() => runVision('khichuri_prototype')}>
              {tr('Example: khichuri', 'উদাহরণ: খিচুড়ি')}
            </button>
          </div>

          {visionLoading && (
            <div className="mt-4 flex items-center gap-2 text-sm text-ink-3">
              <Loader2 className="h-4 w-4 animate-spin" />
              {tr('Checking the photo…', 'ছবি দেখা হচ্ছে…')}
            </div>
          )}
          {visionError && !visionLoading && (
            <p className="mt-4 text-sm text-danger">{tr('The photo check is not available right now.', 'ছবি পরীক্ষা এখন পাওয়া যাচ্ছে না।')}</p>
          )}
          {vision && !visionLoading && (
            <div className="mt-4 space-y-3 rounded-xl border border-line bg-canvas p-4">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <div className="text-xs text-ink-3">{tr('Browning', 'বাদামি রং')}</div>
                  <div className="text-lg font-semibold text-ink tabular-nums">
                    {num(vision.maillard_browning_score, lang)} / {num(100, lang)}
                  </div>
                </div>
                <div>
                  <div className="text-xs text-ink-3">{tr('Meat-like grain', 'মাংসের মতো আঁশ')}</div>
                  <div className="text-lg font-semibold text-ink tabular-nums">
                    {num(vision.fibrous_grain_score, lang)} / {num(100, lang)}
                  </div>
                </div>
              </div>
              <p className="text-sm text-ink-2">{lang === 'bn' ? vision.visual_assessment_bn : vision.visual_assessment_en}</p>
              <ul className="space-y-1.5 border-t border-line pt-3 text-sm text-ink-2">
                {(lang === 'bn' ? vision.formulation_adjustments_bn : vision.formulation_adjustments_en).map((adj, i) => (
                  <li key={i} className="flex gap-2">
                    <Sparkles className="mt-0.5 h-3.5 w-3.5 shrink-0 text-warn" />
                    <span>{adj}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </Card>
      </div>
    </div>
  )
}
