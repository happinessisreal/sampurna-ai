import { useEffect, useRef, useState, type FormEvent } from 'react'
import { CheckCircle2, ImagePlus, Loader2, Send, ShieldCheck, TriangleAlert, X } from 'lucide-react'
import { api, type AdvisorResponse, type ScanResult } from '../../api'
import { num, taka } from '../../fmt'
import type { Lang, Section } from '../../types'
import { Badge, Card, Chip, btn, cx, inputCls } from '../ui'
import { PhotoReport } from './PhotoReport'
import { trackedPeople } from '../track/NutritionTracker'
import { pictureIn, shrinkPicture } from './picture'
import { TYPICAL, advisorReport } from './report'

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
  const [picture, setPicture] = useState<string | null>(null)
  const [pictureError, setPictureError] = useState(false)
  const [dragging, setDragging] = useState(false)
  const [scan, setScan] = useState<ScanResult | null>(null)
  const [scanFailed, setScanFailed] = useState(false)
  const chooser = useRef<HTMLInputElement>(null)

  const addPicture = async (file: Blob) => {
    setPictureError(false)
    try {
      setPicture(await shrinkPicture(file))
    } catch {
      setPictureError(true)
    }
  }
  // Ctrl+V works anywhere on the page, not only inside the box.
  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      const file = pictureIn(e.clipboardData)
      if (!file) return
      e.preventDefault()
      addPicture(file)
    }
    window.addEventListener('paste', onPaste)
    return () => window.removeEventListener('paste', onPaste)
  }, [])

  const ask = async (question: string) => {
    const text = question.trim()
    if (busy || (text.length < 3 && !picture)) return
    setBusy(true)
    setError(false)
    setScanFailed(false)
    setRes(null)
    setScan(null)
    // A picture alone gives the photo report. With a question, the report comes first and the answer is based on it.
    let found: ScanResult | null = null
    if (picture) {
      try {
        found = await api.scan(picture)
        setScan(found)
      } catch {
        setScanFailed(true)
      }
    }
    if (text.length >= 3) {
      try {
        const report = found ? advisorReport(found, trackedPeople()[0] ?? TYPICAL) : undefined
        setRes(await api.advisor(text, picture ?? undefined, report))
      } catch {
        setError(true)
      }
    }
    setBusy(false)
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
        <form
          onSubmit={submit}
          onDragOver={(e) => {
            e.preventDefault()
            setDragging(true)
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={(e) => {
            e.preventDefault()
            setDragging(false)
            const file = pictureIn(e.dataTransfer)
            if (file) addPicture(file)
          }}
        >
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
            onKeyDown={(e) => {
              if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) ask(q)
            }}
            className={cx(inputCls, 'w-full text-base', dragging && 'border-brand bg-brand-soft')}
          />
          <input
            ref={chooser}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0]
              if (file) addPicture(file)
              e.target.value = ''
            }}
          />
          <div className="mt-2 flex items-center gap-3">
            {picture && (
              <span className="relative">
                <img src={picture} alt={tr('Your picture', 'আপনার ছবি')} className="h-20 w-20 rounded-xl border border-line-strong object-cover" />
                <button
                  type="button"
                  onClick={() => setPicture(null)}
                  aria-label={tr('Remove picture', 'ছবি বাদ দিন')}
                  className="absolute -top-2 -right-2 flex h-6 w-6 items-center justify-center rounded-full border border-line-strong bg-surface text-ink-2 hover:text-danger"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </span>
            )}
            <button type="button" className={cx(btn.secondary, 'h-10')} onClick={() => chooser.current?.click()}>
              <ImagePlus className="h-4 w-4" />
              {picture ? tr('Change picture', 'ছবি বদলান') : tr('Add a picture', 'ছবি দিন')}
            </button>
            <span className="text-xs text-ink-3">
              {picture
                ? tr('Press Ask for a nutrition report. You can add a question too.', '“জিজ্ঞেস করুন” চাপলে পুষ্টির রিপোর্ট পাবেন। সাথে প্রশ্নও লিখতে পারেন।')
                : tr('Paste (Ctrl+V), drop or take a photo of food, groceries or a menu.', 'খাবার, বাজার বা মেনুর ছবি পেস্ট করুন (Ctrl+V), টেনে আনুন বা তুলুন।')}
            </span>
          </div>
          {pictureError && <p className="mt-2 text-sm text-warn-ink">{tr('This file could not be opened as a picture.', 'ফাইলটি ছবি হিসেবে খোলা যায়নি।')}</p>}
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
            <button type="submit" className={cx(btn.primary, 'h-12 px-6 text-base')} disabled={busy || (q.trim().length < 3 && !picture)}>
              {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
              {busy ? tr('Thinking…', 'ভাবছে…') : tr('Ask', 'জিজ্ঞেস করুন')}
            </button>
          </div>
        </form>
      </Card>

      {busy && (
        <p className="text-center text-sm text-ink-3">
          {scan
            ? tr('Your photo report is ready below. Now writing the answer to your question.', 'নিচে ছবির রিপোর্ট তৈরি। এখন আপনার প্রশ্নের উত্তর লেখা হচ্ছে।')
            : tr('This can take up to a minute — the advisor is checking prices and plans.', 'এক মিনিট পর্যন্ত লাগতে পারে — পরামর্শক দাম ও পরিকল্পনা যাচাই করছে।')}
        </p>
      )}
      {scanFailed && !busy && (
        <Card tone="warn">
          <p className="text-sm text-warn-ink">
            {tr('The photo could not be read right now. Try again, or pick the foods yourself.', 'ছবিটি এখন পড়া যাচ্ছে না। আবার চেষ্টা করুন, অথবা খাবারগুলো নিজে বাছুন।')}{' '}
            <button
              type="button"
              className={btn.link}
              onClick={() => {
                setScanFailed(false)
                setScan({ kind: 'ingredients', items: [] })
              }}
            >
              {tr('Pick foods myself', 'নিজে বাছব')}
            </button>
          </p>
        </Card>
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
      {scan && <PhotoReport key={JSON.stringify(scan)} lang={lang} scan={scan} onNavigate={onNavigate} />}
    </div>
  )
}
