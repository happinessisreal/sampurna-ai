import { useEffect, useState } from 'react'
import { ArrowRight, Stethoscope } from 'lucide-react'
import { reviews, type ReviewAnswer } from '../../api'
import type { Lang } from '../../types'
import { Card, CardHeader, FieldLabel, btn, cx, inputCls } from '../ui'
import type { Plan } from '../consumer/household'
import { rememberReview, savedReview } from './reviewLink'

/** On the family's menu page: send this menu to a nutritionist, then follow what they say. */
export function ReviewCard({ lang, plan, onOpen }: { lang: Lang; plan: Plan; onOpen: () => void }) {
  const tr = (en: string, bn: string) => (lang === 'bn' ? bn : en)
  const [token, setToken] = useState(savedReview)
  const [answer, setAnswer] = useState<ReviewAnswer | null>(null)
  const [form, setForm] = useState(false)
  const [code, setCode] = useState('')
  const [name, setName] = useState('')
  const [note, setNote] = useState('')
  const [consent, setConsent] = useState(false)
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState('')

  useEffect(() => {
    if (!token) return
    let live = true
    reviews
      .read(token)
      .then((a) => live && setAnswer(a))
      .catch((e: Error) => {
        if (!live || !e.message.startsWith('HTTP 404')) return
        rememberReview('') // the nutritionist deleted it
        setToken('')
      })
    return () => {
      live = false
    }
  }, [token])

  const submit = async () => {
    setBusy(true)
    setProblem('')
    try {
      const { pantry: _p, fromPhoto: _f, ...shared } = plan
      const r = await reviews.send({ code: code.trim(), name: name.trim(), note: note.trim(), plan: shared, consent })
      rememberReview(r.token)
      setAnswer(null)
      setToken(r.token)
      setForm(false)
    } catch (e) {
      const m = (e as Error).message
      setProblem(
        m.startsWith('HTTP 404')
          ? tr('No nutritionist has this code. Check it with them.', 'এই কোডে কোনো পুষ্টিবিদ নেই। তাঁর কাছ থেকে মিলিয়ে নিন।')
          : m.startsWith('HTTP 429')
            ? tr('This nutritionist has too many charts waiting. Try later.', 'এই পুষ্টিবিদের কাছে অনেক তালিকা জমা আছে। পরে চেষ্টা করুন।')
            : tr('Could not send it. Check your internet and try again.', 'পাঠানো যায়নি। ইন্টারনেট দেখে আবার চেষ্টা করুন।')
      )
    } finally {
      setBusy(false)
    }
  }

  const status = answer?.status ?? 'pending'
  return (
    <Card className="no-print">
      <CardHeader
        icon={Stethoscope}
        title={tr('Have a nutritionist check this', 'পুষ্টিবিদকে দিয়ে যাচাই করান')}
        subtitle={token ? undefined : tr('They look at the menu, change what is needed, and send you the chart with recipes.', 'তিনি মেনু দেখে দরকারমতো বদলে রেসিপিসহ তালিকা পাঠাবেন।')}
      />
      {token && !form ? (
        <>
          <p className="text-sm text-ink-2">
            {status === 'approved'
              ? tr('Your chart is approved.', 'আপনার তালিকা অনুমোদিত হয়েছে।')
              : status === 'changes'
                ? tr('Your nutritionist wrote to you:', 'আপনার পুষ্টিবিদ লিখেছেন:')
                : tr('Sent. Your nutritionist has not answered yet. Look here again later.', 'পাঠানো হয়েছে। পুষ্টিবিদ এখনও উত্তর দেননি। পরে এখানে আবার দেখুন।')}
          </p>
          {status === 'changes' && answer?.message && <p className="mt-2 rounded-xl bg-brand-soft px-4 py-3 text-sm whitespace-pre-wrap text-ink">{answer.message}</p>}
          <div className="mt-3 flex flex-wrap gap-2">
            {status === 'approved' && (
              <button type="button" className={btn.primary} onClick={onOpen}>
                {tr('Open the approved chart and recipes', 'অনুমোদিত তালিকা ও রেসিপি দেখুন')}
                <ArrowRight className="h-4 w-4" />
              </button>
            )}
            <button type="button" className={btn.secondary} onClick={() => setForm(true)}>
              {tr('Send my menu again', 'মেনু আবার পাঠান')}
            </button>
          </div>
        </>
      ) : !form ? (
        <button type="button" className={btn.primary} onClick={() => setForm(true)}>
          {tr('Send my menu', 'আমার মেনু পাঠান')}
        </button>
      ) : (
        <form
          className="grid gap-3 sm:grid-cols-2"
          onSubmit={(e) => {
            e.preventDefault()
            submit()
          }}
        >
          <label>
            <FieldLabel>{tr("Your nutritionist's code", 'পুষ্টিবিদের দেওয়া কোড')}</FieldLabel>
            <input required minLength={6} maxLength={8} autoCapitalize="characters" autoComplete="off" value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} className={cx(inputCls, 'h-11 w-full font-mono tracking-widest')} />
          </label>
          <label>
            <FieldLabel>{tr('Your name', 'আপনার নাম')}</FieldLabel>
            <input required maxLength={80} value={name} onChange={(e) => setName(e.target.value)} className={cx(inputCls, 'h-11 w-full')} />
          </label>
          <label className="sm:col-span-2">
            <FieldLabel>{tr('Anything they should know? Illness, medicine, foods you dislike', 'কিছু জানাতে চান? রোগ, ওষুধ, অপছন্দের খাবার')}</FieldLabel>
            <textarea rows={2} maxLength={1000} value={note} onChange={(e) => setNote(e.target.value)} className={cx(inputCls, 'w-full resize-y')} />
          </label>
          <label className="flex items-start gap-2 text-sm text-ink-2 sm:col-span-2">
            <input type="checkbox" required checked={consent} onChange={(e) => setConsent(e.target.checked)} className="mt-1 h-4 w-4 accent-brand" />
            {tr('Share my name, this note, who eats, our budget, allergies and menu with this nutritionist.', 'আমার নাম, এই নোট, কারা খান, বাজেট, অ্যালার্জি ও মেনু এই পুষ্টিবিদকে দেখাতে রাজি আছি।')}
          </label>
          <div className="flex flex-wrap gap-2 sm:col-span-2">
            <button type="submit" disabled={busy || !consent} className={btn.primary}>
              {tr('Send', 'পাঠান')}
            </button>
            <button type="button" className={btn.secondary} onClick={() => setForm(false)}>
              {tr('Cancel', 'বাতিল')}
            </button>
          </div>
          {problem && <p className="text-sm text-danger-ink sm:col-span-2">{problem}</p>}
        </form>
      )}
    </Card>
  )
}
