import { useEffect, useState } from 'react'
import { CheckCircle2, Clock, Factory, FlaskConical, ListChecks, Loader2, ShieldCheck, Sparkles, Workflow } from 'lucide-react'
import { num, taka } from '../fmt'
import { COPY } from '../i18n'
import { DeveloperTools } from './DeveloperTools'
import { Badge, Card, CardHeader, Chip, NumberBadge, Stat, btn, cx, inputCls } from './ui'
import type { FormulateAgentResponse, Lang, Preset } from '../types'

interface Props {
  lang: Lang
  presets: Preset[]
  agentResult: FormulateAgentResponse | null
  loading: boolean
  onRunAgent: (brief: string) => void
  aiConfigured: boolean
}

const DEFAULT_BRIEF: Record<Lang, string> = {
  bn: 'ঢাকার পরিবারের জন্য প্রতি পরিবেশনে ১৬ টাকার মধ্যে, ডালের কাঁচা গন্ধ ছাড়া, সম্পূর্ণ প্রোটিনের উদ্ভিজ্জ কিমা তৈরি করো',
  en: 'A plant-based keema with complete protein and no beany taste, under ৳16 per serving, for Dhaka families',
}

export function AgentCopilot({ lang, presets, agentResult, loading, onRunAgent, aiConfigured }: Props) {
  const t = COPY[lang]
  const tr = (en: string, bn: string) => (lang === 'bn' ? bn : en)
  const [brief, setBrief] = useState(DEFAULT_BRIEF[lang])

  // Follow the language switch while the box still holds the default example.
  useEffect(() => {
    setBrief((b) => (b === DEFAULT_BRIEF.bn || b === DEFAULT_BRIEF.en ? DEFAULT_BRIEF[lang] : b))
  }, [lang])

  const r = agentResult

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader icon={Sparkles} title={t.agent_title} />
        <form
          onSubmit={(e) => {
            e.preventDefault()
            if (brief.trim()) onRunAgent(brief.trim())
          }}
        >
          <textarea
            value={brief}
            onChange={(e) => setBrief(e.target.value)}
            rows={3}
            aria-label={t.agent_title}
            placeholder={tr('Describe the product, budget and any dietary needs…', 'পণ্য, বাজেট ও খাদ্য-চাহিদা লিখুন…')}
            className={cx(inputCls, 'w-full resize-y leading-relaxed')}
          />
          <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs text-ink-3">{tr('Examples:', 'উদাহরণ:')}</span>
              {presets.map((p) => (
                <Chip
                  key={p.id}
                  onClick={() => {
                    const text = lang === 'bn' ? p.brief_bn : p.brief_en
                    setBrief(text)
                    onRunAgent(text)
                  }}
                >
                  {lang === 'bn' ? p.name_bn : p.name_en}
                </Chip>
              ))}
            </div>
            <button type="submit" disabled={loading || !brief.trim()} className={btn.primary}>
              {loading && <Loader2 className="h-4 w-4 animate-spin" />}
              {loading ? t.agent_running : t.agent_run}
            </button>
          </div>
        </form>
        {!aiConfigured && (
          <p className="mt-4 border-t border-line pt-4 text-xs text-ink-3">
            {tr(
              'No AI service is connected on this server, so the assistant uses built-in rules. All amounts and costs are still calculated exactly; the wording is simpler.',
              'এই সার্ভারে কোনো AI সেবা যুক্ত নেই, তাই সহকারী নির্ধারিত নিয়মে কাজ করছে। সব পরিমাণ ও খরচ তবুও সঠিকভাবে হিসাব হয়; বর্ণনা সহজতর।'
            )}
          </p>
        )}
      </Card>

      {r && (
        <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12">
          <div className="space-y-6 lg:col-span-7">
            <Card>
              <div className="mb-5 flex flex-wrap items-start justify-between gap-3">
                <div>
                  <Badge>{tr('Amounts calculated, not guessed', 'পরিমাণ হিসাব করা, অনুমান নয়')}</Badge>
                  <h3 className="mt-2 text-xl font-semibold tracking-tight text-ink">
                    {lang === 'bn' ? r.product_name_bn : r.product_name_en}
                  </h3>
                  <p className="mt-0.5 text-sm text-ink-3">
                    {lang === 'bn' ? r.product_format_bn : r.product_format_en} ·{' '}
                    {lang === 'bn' ? r.target_customer_bn : r.target_customer_en}
                  </p>
                </div>
              </div>
              <div className="mb-6 grid grid-cols-3 gap-3">
                <Stat label={t.kpi_cost} value={taka(r.score.cost_per_20g_protein_bdt, lang, 2)} />
                <Stat label={t.kpi_co2} value={`${num(r.score.co2e_per_20g_protein_g, lang)} g`} />
                <Stat label={t.kpi_quality} value={num(r.score.active_quality_score, lang, 2)} />
              </div>

              <h4 className="mb-2 flex items-center gap-2 text-sm font-semibold text-ink">
                <FlaskConical className="h-4 w-4 text-brand" />
                {tr('Why it tastes good', 'কেন সুস্বাদু')}
              </h4>
              <p className="mb-6 text-sm leading-relaxed text-ink-2">
                {lang === 'bn' ? r.molecular_summary_bn : r.molecular_summary_en}
              </p>

              <h4 className="mb-3 flex items-center gap-2 text-sm font-semibold text-ink">
                <ListChecks className="h-4 w-4 text-brand" />
                {t.recipe_title}
              </h4>
              <ol className="mb-6 space-y-3">
                {(lang === 'bn' ? r.recipe_steps_bn : r.recipe_steps_en).map((step, i) => (
                  <li key={i} className="flex gap-3">
                    <NumberBadge n={i + 1} lang={lang} tone="soft" />
                    <span className="text-sm leading-6 text-ink-2">{step}</span>
                  </li>
                ))}
              </ol>

              <h4 className="mb-2 flex items-center gap-2 text-sm font-semibold text-ink">
                <Factory className="h-4 w-4 text-brand" />
                {tr('Factory process (1,000 kg batch)', 'কারখানার প্রক্রিয়া (১,০০০ কেজি ব্যাচ)')}
              </h4>
              <p className="text-sm leading-relaxed text-ink-2">
                {lang === 'bn' ? r.industrial_process_bn : r.industrial_process_en}
              </p>
            </Card>

            <Card tone="warn">
              <CardHeader icon={Sparkles} title={t.hypo_title} right={<Badge tone="warn">{t.hypo_badge}</Badge>} />
              <ul className="space-y-2 text-sm text-warn-ink">
                {(lang === 'bn' ? r.hypotheses_to_test_bn : r.hypotheses_to_test_en).map((h, i) => (
                  <li key={i} className="flex gap-2">
                    <span className="mt-2 h-1 w-1 shrink-0 rounded-full bg-warn" />
                    <span>{h}</span>
                  </li>
                ))}
              </ul>
            </Card>
          </div>

          <div className="space-y-6 lg:col-span-5">
            <Card>
              <CardHeader
                icon={Workflow}
                title={tr('How it was made', 'কীভাবে তৈরি হলো')}
                right={<Badge tone="neutral">{r.ai_provider}</Badge>}
              />
              <ol className="space-y-5">
                {r.agent_trace.map((step) => (
                  <li key={step.step} className="flex gap-3">
                    <NumberBadge n={step.step} lang={lang} />
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-sm leading-6 font-medium text-ink">
                          {lang === 'bn' ? step.agent_name_bn : step.agent_name_en}
                        </span>
                        <Badge tone="neutral" icon={Clock}>
                          {num(step.latency_ms, lang)} ms
                        </Badge>
                      </div>
                      <p className="mt-1 text-sm text-ink-2">{lang === 'bn' ? step.summary_bn : step.summary_en}</p>
                      {(step.tools_called.length > 0 || step.cited_dois.length > 0) && (
                        <div className="mt-2 flex flex-wrap gap-1.5">
                          {step.tools_called.map((tool) => (
                            <span key={tool} className="font-code rounded-md bg-muted px-1.5 py-0.5 text-xs text-ink-3">
                              {tool}
                            </span>
                          ))}
                          {step.cited_dois.map((doi) => (
                            <a
                              key={doi}
                              href={`https://doi.org/${doi}`}
                              target="_blank"
                              rel="noreferrer"
                              className="rounded-md bg-brand-soft px-1.5 py-0.5 text-xs text-brand hover:underline"
                            >
                              DOI {doi}
                            </a>
                          ))}
                        </div>
                      )}
                    </div>
                  </li>
                ))}
              </ol>
            </Card>

            <Card tone="brand">
              <CardHeader icon={ShieldCheck} title={tr('Fact check', 'তথ্য যাচাই')} />
              <ul className="space-y-2 text-sm text-ink-2">
                {(lang === 'bn' ? r.audit_notes_bn : r.audit_notes_en).map((note, i) => (
                  <li key={i} className="flex gap-2">
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-brand" />
                    <span>{note}</span>
                  </li>
                ))}
              </ul>
            </Card>
          </div>
        </div>
      )}

      <DeveloperTools lang={lang} />
    </div>
  )
}
