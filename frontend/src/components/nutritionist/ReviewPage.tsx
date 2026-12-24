import { useEffect, useState } from 'react'
import { BadgeCheck, Hourglass, MessageSquareText, Printer } from 'lucide-react'
import { reviews, type ReviewAnswer } from '../../api'
import type { Lang } from '../../types'
import { Card, EmptyState, Skeleton, btn } from '../ui'
import { ChartView } from './ChartView'
import { currentReview, rememberReview, savedReview } from './reviewLink'

/** Opened from the client's private link (?review=TOKEN): the nutritionist's answer. */
export function ReviewPage({ lang }: { lang: Lang }) {
  const tr = (en: string, bn: string) => (lang === 'bn' ? bn : en)
  const [token] = useState(currentReview)
  const [answer, setAnswer] = useState<ReviewAnswer | null>(null)
  const [error, setError] = useState<'gone' | 'offline' | null>(token ? null : 'gone')

  useEffect(() => {
    if (!token) return
    let live = true
    reviews
      .read(token)
      .then((a) => {
        if (!live) return
        setAnswer(a)
        if (!savedReview()) rememberReview(token)
      })
      .catch((e: Error) => live && setError(e.message.startsWith('HTTP 404') ? 'gone' : 'offline'))
    return () => {
      live = false
    }
  }, [token])

  if (error)
    return (
      <EmptyState>
        {error === 'gone'
          ? tr('This link does not open a chart. Ask your nutritionist for a new one.', 'এই লিংকে কোনো তালিকা নেই। পুষ্টিবিদের কাছে নতুন লিংক চান।')
          : tr('Could not reach the server. Check your internet and reload the page.', 'সার্ভারে পৌঁছানো যায়নি। ইন্টারনেট দেখে পাতাটি আবার খুলুন।')}
      </EmptyState>
    )
  if (!answer) return <Skeleton className="h-64" />
  if (answer.status !== 'approved' || !answer.chart)
    return (
      <EmptyState icon={answer.status === 'changes' ? MessageSquareText : Hourglass}>
        {answer.status === 'changes' ? (
          <>
            <p className="font-semibold text-ink">{tr('Your nutritionist wants something changed first', 'পুষ্টিবিদ আগে কিছু বদলাতে বলেছেন')}</p>
            <p className="mt-2 whitespace-pre-wrap">{answer.message}</p>
          </>
        ) : (
          tr('Your nutritionist is still checking this chart. The recipes open when it is approved.', 'পুষ্টিবিদ এখনও তালিকাটি দেখছেন। অনুমোদন হলে রেসিপি খুলবে।')
        )}
      </EmptyState>
    )
  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <Card tone="brand">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <BadgeCheck className="mt-0.5 h-6 w-6 shrink-0 text-brand" />
            <div>
              <h2 className="text-lg font-bold text-ink">{answer.name}</h2>
              <p className="text-sm text-ink-2">
                {answer.reviewer ? tr(`Approved by ${answer.reviewer}`, `অনুমোদন করেছেন ${answer.reviewer}`) : tr('Approved by your nutritionist', 'আপনার পুষ্টিবিদ অনুমোদন করেছেন')}
                {answer.decided && ` · ${new Date(answer.decided * 1000).toLocaleDateString(lang === 'bn' ? 'bn-BD' : 'en-GB', { day: 'numeric', month: 'long', year: 'numeric' })}`}
              </p>
            </div>
          </div>
          <button type="button" className={`${btn.secondary} no-print`} onClick={() => window.print()}>
            <Printer className="h-3.5 w-3.5" />
            {tr('Print', 'প্রিন্ট')}
          </button>
        </div>
        {answer.message && <p className="mt-3 text-sm whitespace-pre-wrap text-ink">{answer.message}</p>}
      </Card>
      <ChartView lang={lang} chart={answer.chart} />
    </div>
  )
}
