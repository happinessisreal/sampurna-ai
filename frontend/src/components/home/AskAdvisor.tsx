import { useState, type FormEvent } from 'react'
import { CheckCircle2, Loader2, Send, ShieldCheck, TriangleAlert } from 'lucide-react'
import { api, type AdvisorResponse } from '../../api'
import { num, taka } from '../../fmt'
import type { Lang, Section } from '../../types'
import { Badge, Card, Chip, btn, cx, inputCls } from '../ui'

const EXAMPLES: Array<{ en: string; bn: string }> = [
  { en: 'We are 5 people with 1200 taka a week. What should we eat?', bn: 'আমরা ৫ জন, সপ্তাহে ১২০০ টাকা। কী খাব?' },
  { en: 'I am a student in a mess with 500 taka a week.', bn: 'আমি মেসে থাকি, সপ্তাহে ৫০০ টাকা।' },
  { en: 'Which foods go well with rice to make complete protein?', bn: 'ভাতের সাথে কোন খাবার খেলে প্রোটিন সম্পূর্ণ হয়?' },
]

/** Ask the Protein Advisor in your own words. Numbers come from Sampurna's own calculator tools. */
export function AskAdvisor({ lang, onNavigate }: { lang: Lang; onNavigate: (s: Section) => void }) {
  const tr = (en: string, bn: string) => (lang === 'bn' ? bn : en)
  const [q, setQ] = useState('')
  const [busy, setBusy] = useState(false)
  const [res, setRes] = useState<AdvisorResponse | null>(null)
  const [error, setError] = useState(false)

  const ask = async (question: string) => {
    if (question.trim().length < 3) return
    setBusy(true)
    setError(false)
    try {
      setRes(await api.advisor(question.trim()))
    } catch {
      setError(true)
    } finally {
      setBusy(false)
    }
  }
  const submit = (e: FormEvent) => {
    e.preventDefault()
    ask(q)
  }
  const a = res?.advice
  const usedAi = Boolean(res?.model)
  const safety = res?.framework === 'fixed safety answer'

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <Card>
        <form onSubmit={submit}>
          <label htmlFor="ask" className="mb-2 block text-sm font-medium text-ink-2">
            {tr('Your question', 'আপনার প্রশ্ন')}
          </label>
          <textarea
            id="ask"
            rows={3}
            maxLength={500}
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder={tr(EXAMPLES[0].en, EXAMPLES[0].bn)}
            className={cx(inputCls, 'w-full text-base')}
          />
          <div className="mt-3 flex flex-wrap gap-2">
            {EXAMPLES.map((ex) => (
              <Chip
                key={ex.en}
                onClick={() => {
                  const text = tr(ex.en, ex.bn)
                  setQ(text)
                  ask(text)
                }}
              >
                {tr(ex.en, ex.bn)}
              </Chip>
            ))}
          </div>
          <div className="mt-4 flex justify-end">
            <button type="submit" className={cx(btn.primary, 'h-12 px-6 text-base')} disabled={busy || q.trim().length < 3}>
              {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
              {busy ? tr('Thinking…', 'ভাবছে…') : tr('Ask', 'জিজ্ঞেস করুন')}
            </button>
          </div>
        </form>
      </Card>

      {busy && (
        <p className="text-center text-sm text-ink-3">
          {tr('This can take up to a minute — the advisor is checking prices and plans.', 'এক মিনিট পর্যন্ত লাগতে পারে — পরামর্শক দাম ও পরিকল্পনা যাচাই করছে।')}
        </p>
      )}
      {error && (
        <Card tone="warn">
          <p className="flex items-center gap-2 text-sm text-warn-ink">
            <TriangleAlert className="h-4 w-4" />
            {tr('Could not get an answer. Please try again.', 'উত্তর পাওয়া যায়নি। আবার চেষ্টা করুন।')}
          </p>
        </Card>
      )}

      {a && !busy && (
        <Card>
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone={usedAi ? 'brand' : 'neutral'} icon={ShieldCheck}>
              {usedAi
                ? tr('AI answer · numbers from our calculator', 'AI উত্তর · সংখ্যাগুলো আমাদের হিসাব-যন্ত্র থেকে')
                : safety
                  ? tr('Safety advice', 'নিরাপত্তা পরামর্শ')
                  : tr('Calculator answer (AI not available)', 'হিসাব-যন্ত্রের উত্তর (AI চালু নেই)')}
            </Badge>
          </div>
          <p className="mt-3 text-base leading-relaxed whitespace-pre-line text-ink">{a.answer}</p>
          <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3">
            {a.protein_g_per_day != null && (
              <div className="rounded-xl bg-canvas p-3">
                <div className="text-xs text-ink-3">{tr('Protein a day', 'দিনে প্রোটিন')}</div>
                <div className="text-lg font-semibold text-ink tabular-nums">
                  {num(a.protein_g_per_day, lang)} {tr('g', 'গ্রাম')}
                </div>
              </div>
            )}
            {a.weekly_cost_bdt != null && (
              <div className="rounded-xl bg-canvas p-3">
                <div className="text-xs text-ink-3">{tr('A week costs about', 'সপ্তাহে খরচ প্রায়')}</div>
                <div className="text-lg font-semibold text-ink tabular-nums">{taka(a.weekly_cost_bdt, lang)}</div>
              </div>
            )}
            {a.within_budget != null && (
              <div className={cx('rounded-xl p-3', a.within_budget ? 'bg-brand-soft' : 'bg-danger-soft')}>
                <div className="text-xs text-ink-3">{tr('Budget', 'বাজেট')}</div>
                <div className={cx('flex items-center gap-1.5 text-lg font-semibold', a.within_budget ? 'text-brand' : 'text-danger-ink')}>
                  {a.within_budget && <CheckCircle2 className="h-4 w-4" />}
                  {a.within_budget ? tr('Enough', 'যথেষ্ট') : tr('Short', 'কম')}
                </div>
              </div>
            )}
          </div>
          {a.foods.length > 0 && (
            <div className="mt-4">
              <div className="mb-1.5 text-xs font-medium text-ink-3">{tr('Foods to buy', 'যা কিনবেন')}</div>
              <div className="flex flex-wrap gap-2">
                {a.foods.map((f) => (
                  <Badge key={f} tone="neutral">
                    {f}
                  </Badge>
                ))}
              </div>
            </div>
          )}
          <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-line pt-4">
            <p className="text-xs text-ink-3">{tr('General guidance, not medical advice.', 'সাধারণ নির্দেশনা, চিকিৎসা পরামর্শ নয়।')}</p>
            <button type="button" className={btn.secondary} onClick={() => onNavigate('advisor')}>
              {tr('Get a full plan with the Advisor', 'পরামর্শ থেকে পুরো পরিকল্পনা নিন')}
            </button>
          </div>
        </Card>
      )}
    </div>
  )
}
