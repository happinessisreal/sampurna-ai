import { useEffect, useState, type FormEvent, type ReactNode } from 'react'
import { Building2, CheckCircle2, GraduationCap, Loader2, Lock, Stethoscope, Users } from 'lucide-react'
import { pilot, type PilotRole, type PilotSummary } from '../../api'
import { num } from '../../fmt'
import type { Lang } from '../../types'
import { Card, CardHeader, NumberBadge, Segmented, btn, cx, inputCls } from '../ui'

const ROLES: Array<{ id: PilotRole; icon: typeof Users; en: string; bn: string; sub_en: string; sub_bn: string }> = [
  { id: 'family', icon: Users, en: 'Family', bn: 'পরিবার', sub_en: 'Plan and cook for your home', sub_bn: 'বাড়ির জন্য পরিকল্পনা ও রান্না' },
  { id: 'student', icon: GraduationCap, en: 'Student', bn: 'ছাত্র-ছাত্রী', sub_en: 'Mess, hostel or living alone', sub_bn: 'মেস, হোস্টেল বা একা থাকেন' },
  { id: 'nutritionist', icon: Stethoscope, en: 'Nutritionist', bn: 'পুষ্টিবিদ', sub_en: 'Check our science, use it with clients', sub_bn: 'আমাদের বিজ্ঞান যাচাই ও ক্লায়েন্টদের সাথে ব্যবহার' },
  { id: 'canteen', icon: Building2, en: 'Canteen / food business', bn: 'ক্যান্টিন / খাদ্য ব্যবসা', sub_en: 'Factory, school or office meals', sub_bn: 'কারখানা, স্কুল বা অফিসের খাবার' },
]

/** Same rule as the server: a Bangladeshi mobile, an international number or an email. */
const canReach = (raw: string) => {
  const v = raw.trim()
  const phone = v.replace(/[০-৯]/g, (d) => String('০১২৩৪৫৬৭৮৯'.indexOf(d))).replace(/[\s().-]/g, '')
  return /^((\+?88)?01[3-9]\d{8}|\+[1-9]\d{7,14})$/.test(phone) || /^[^\s@]+@[^\s@]+\.[^\s@.]{2,}$/.test(v)
}

const roleLabel = (id: PilotRole, lang: Lang) => {
  const r = ROLES.find((x) => x.id === id)!
  return lang === 'bn' ? r.bn : r.en
}

/** Join the pilot: progress toward the pilot targets, a short sign-up form and a weekly check-in. */
export function PilotProgram({ lang }: { lang: Lang }) {
  const tr = (en: string, bn: string) => (lang === 'bn' ? bn : en)
  const [summary, setSummary] = useState<PilotSummary | null>(null)
  const refresh = () => pilot.summary().then(setSummary).catch(() => undefined)
  useEffect(() => {
    refresh()
  }, [])

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <Card>
        <p className="text-sm leading-relaxed text-ink-2">
          {tr(
            'Before Sampurna grows, we want to be sure it really helps — that the food is affordable, tasty and easy to follow, and that the science holds up. So we are testing it with a small group first.',
            'সম্পূর্ণা বড় করার আগে আমরা নিশ্চিত হতে চাই যে এটি সত্যিই কাজে আসে — খাবার সাশ্রয়ী, সুস্বাদু ও মানা সহজ, আর বিজ্ঞান ঠিক আছে। তাই প্রথমে একটি ছোট দলের সাথে পরীক্ষা করছি।'
          )}
        </p>
        <ol className="mt-4 grid gap-3 sm:grid-cols-3">
          {[
            [tr('Use Sampurna for 2–4 weeks to plan, shop and cook.', '২–৪ সপ্তাহ সম্পূর্ণা দিয়ে পরিকল্পনা, বাজার ও রান্না করুন।')],
            [tr('Answer a 1-minute check-in each week.', 'প্রতি সপ্তাহে ১ মিনিটের ছোট মতামত দিন।')],
            [tr('If you like, talk to us for 15 minutes about what to improve.', 'চাইলে কী উন্নত করা যায় তা নিয়ে ১৫ মিনিট কথা বলুন।')],
          ].map(([t], i) => (
            <li key={i} className="flex gap-3 rounded-xl bg-canvas p-3 text-sm text-ink-2">
              <NumberBadge n={i + 1} lang={lang} />
              <span>{t}</span>
            </li>
          ))}
        </ol>
      </Card>

      {summary && (
        <Card>
          <CardHeader title={tr('Pilot progress', 'পাইলটের অগ্রগতি')} subtitle={tr('People who have joined so far', 'এখন পর্যন্ত যারা যোগ দিয়েছেন')} />
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {ROLES.map((r) => {
              const have = summary.signups[r.id] ?? 0
              const target = summary.targets[r.id]
              const pct = target ? Math.min(100, (have / target[1]) * 100) : 0
              return (
                <div key={r.id} className="rounded-xl border border-line bg-canvas p-3.5">
                  <div className="flex items-center gap-2 text-xs font-medium text-ink-3">
                    <r.icon className="h-4 w-4 text-brand" />
                    {tr(r.en, r.bn)}
                  </div>
                  <div className="mt-1 text-2xl font-semibold text-ink tabular-nums">
                    {num(have, lang)}
                    {target && (
                      <span className="text-sm font-normal text-ink-3">
                        {' '}
                        / {num(target[0], lang)}–{num(target[1], lang)}
                      </span>
                    )}
                  </div>
                  {target && (
                    <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-muted">
                      <div className="h-full rounded-full bg-brand-solid" style={{ width: `${Math.max(2, pct)}%` }} />
                    </div>
                  )}
                </div>
              )
            })}
          </div>
          {summary.checkins.count > 0 && summary.checkins.avg_ease != null && (
            <p className="mt-3 text-xs text-ink-3">
              {tr(
                `${summary.checkins.count} check-ins so far · average ease ${summary.checkins.avg_ease} out of 5`,
                `এখন পর্যন্ত ${num(summary.checkins.count, lang)}টি মতামত · গড় সহজতা ৫-এর মধ্যে ${num(summary.checkins.avg_ease, lang, 1)}`
              )}
            </p>
          )}
        </Card>
      )}

      <SignupForm lang={lang} onDone={refresh} />
      <CheckinForm lang={lang} onDone={refresh} />
    </div>
  )
}

function SignupForm({ lang, onDone }: { lang: Lang; onDone: () => void }) {
  const tr = (en: string, bn: string) => (lang === 'bn' ? bn : en)
  const [role, setRole] = useState<PilotRole>('family')
  const [name, setName] = useState('')
  const [contact, setContact] = useState('')
  const [area, setArea] = useState('')
  const [size, setSize] = useState('')
  const [note, setNote] = useState('')
  const [consent, setConsent] = useState(false)
  const [state, setState] = useState<'idle' | 'busy' | 'done' | 'error'>('idle')

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    if (!consent || !canReach(contact)) return
    setState('busy')
    try {
      await pilot.signup({
        role,
        contact: contact.trim(),
        name: name.trim() || undefined,
        area: area.trim() || undefined,
        household_size: role === 'family' && parseInt(size, 10) > 0 ? parseInt(size, 10) : undefined,
        note: note.trim() || undefined,
        consent,
        lang,
      })
      setState('done')
      onDone()
    } catch {
      setState('error')
    }
  }

  if (state === 'done')
    return (
      <Card tone="brand" className="text-center">
        <CheckCircle2 className="mx-auto h-10 w-10 text-brand" />
        <h3 className="mt-2 text-lg font-semibold text-ink">{tr('Thank you for joining!', 'যোগ দেওয়ার জন্য ধন্যবাদ!')}</h3>
        <p className="mt-1 text-sm text-ink-2">
          {tr(`We will contact you soon as a ${roleLabel(role, lang)} in the pilot.`, `পাইলটে ${roleLabel(role, lang)} হিসেবে আমরা শিগগির আপনার সাথে যোগাযোগ করব।`)}
        </p>
      </Card>
    )

  return (
    <Card>
      <CardHeader title={tr('Join the pilot', 'পাইলটে যোগ দিন')} subtitle={tr('Takes one minute.', 'এক মিনিট লাগবে।')} />
      <form onSubmit={submit} className="space-y-5">
        <fieldset>
          <legend className="mb-2 text-sm font-medium text-ink-2">{tr('I am a…', 'আমি একজন…')}</legend>
          <div className="grid gap-2 sm:grid-cols-2">
            {ROLES.map((r) => (
              <button
                key={r.id}
                type="button"
                aria-pressed={role === r.id}
                onClick={() => setRole(r.id)}
                className={cx(
                  'flex min-h-16 items-center gap-3 rounded-xl border px-4 py-3 text-left transition',
                  role === r.id ? 'border-brand bg-brand-soft' : 'border-line-strong bg-surface hover:border-brand'
                )}
              >
                <r.icon className="h-5 w-5 shrink-0 text-brand" />
                <span>
                  <span className="block font-semibold text-ink">{tr(r.en, r.bn)}</span>
                  <span className="block text-xs text-ink-3">{tr(r.sub_en, r.sub_bn)}</span>
                </span>
              </button>
            ))}
          </div>
        </fieldset>

        <div className="grid gap-4 sm:grid-cols-2">
          <Field label={tr('Phone or email *', 'ফোন বা ইমেইল *')}>
            <input
              required
              minLength={5}
              maxLength={80}
              inputMode="email"
              aria-invalid={(contact !== '' && !canReach(contact)) || undefined}
              value={contact}
              onChange={(e) => setContact(e.target.value)}
              placeholder="01XXXXXXXXX"
              className={cx(inputCls, 'h-12 w-full text-base')}
            />
            {contact.trim().length > 4 && !canReach(contact) && (
              <span className="mt-1 block text-xs text-danger-ink">
                {tr('Write a full mobile number (01712345678) or email.', 'পুরো মোবাইল নম্বর (০১৭১২৩৪৫৬৭৮) বা ইমেইল লিখুন।')}
              </span>
            )}
          </Field>
          <Field label={tr('Name (optional)', 'নাম (ইচ্ছা হলে)')}>
            <input
              maxLength={80}
              autoComplete="name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className={cx(inputCls, 'h-12 w-full text-base')}
            />
          </Field>
          <Field label={tr('Area / district (optional)', 'এলাকা / জেলা (ইচ্ছা হলে)')}>
            <input
              maxLength={80}
              value={area}
              onChange={(e) => setArea(e.target.value)}
              placeholder={tr('e.g. Mirpur, Dhaka', 'যেমন: মিরপুর, ঢাকা')}
              className={cx(inputCls, 'h-12 w-full text-base')}
            />
          </Field>
          {role === 'family' && (
            <Field label={tr('People at home (optional)', 'বাড়িতে কতজন (ইচ্ছা হলে)')}>
              <input
                type="number"
                inputMode="numeric"
                min={1}
                max={50}
                value={size}
                onChange={(e) => setSize(e.target.value)}
                className={cx(inputCls, 'no-spin h-12 w-full text-base')}
              />
            </Field>
          )}
        </div>
        <Field label={tr('Anything we should know? (optional)', 'আর কিছু জানাতে চান? (ইচ্ছা হলে)')}>
          <textarea maxLength={500} rows={2} value={note} onChange={(e) => setNote(e.target.value)} className={cx(inputCls, 'w-full text-base')} />
        </Field>

        <label className="flex items-start gap-3 rounded-xl bg-canvas p-3.5 text-sm text-ink-2">
          <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} className="mt-0.5 h-5 w-5 shrink-0 accent-brand" />
          <span>
            {tr(
              'I agree that the Sampurna team may contact me about the pilot. My details are used only for the pilot and are never shared or shown publicly.',
              'আমি রাজি যে সম্পূর্ণা দল পাইলট নিয়ে আমার সাথে যোগাযোগ করবে। আমার তথ্য শুধু পাইলটের কাজে ব্যবহার হবে, কারো সাথে শেয়ার বা প্রকাশ করা হবে না।'
            )}
          </span>
        </label>

        {state === 'error' && (
          <p className="text-sm text-danger-ink">{tr('Could not send. Please try again.', 'পাঠানো যায়নি। আবার চেষ্টা করুন।')}</p>
        )}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <span className="flex items-center gap-1.5 text-xs text-ink-3">
            <Lock className="h-3.5 w-3.5" />
            {tr('Only the pilot team can see contact details.', 'যোগাযোগের তথ্য শুধু পাইলট দল দেখতে পারে।')}
          </span>
          <button type="submit" className={cx(btn.primary, 'h-12 px-6 text-base')} disabled={!consent || !canReach(contact) || state === 'busy'}>
            {state === 'busy' && <Loader2 className="h-4 w-4 animate-spin" />}
            {tr('Join the pilot', 'পাইলটে যোগ দিন')}
          </button>
        </div>
      </form>
    </Card>
  )
}

function CheckinForm({ lang, onDone }: { lang: Lang; onDone: () => void }) {
  const tr = (en: string, bn: string) => (lang === 'bn' ? bn : en)
  const [ease, setEase] = useState(0)
  const [followed, setFollowed] = useState<'yes' | 'partly' | 'no' | ''>('')
  const [affordable, setAffordable] = useState<'yes' | 'no' | ''>('')
  const [comment, setComment] = useState('')
  const [sent, setSent] = useState(false)

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    if (!ease) return
    await pilot
      .checkin({ ease, followed: followed || undefined, affordable: affordable || undefined, comment: comment.trim() || undefined, lang })
      .catch(() => undefined)
    setSent(true)
    onDone()
  }

  return (
    <Card>
      <CardHeader
        title={tr('Already in the pilot? Weekly check-in', 'পাইলটে আছেন? সাপ্তাহিক মতামত')}
        subtitle={tr('Three quick questions about this week.', 'এই সপ্তাহ নিয়ে তিনটি ছোট প্রশ্ন।')}
      />
      {sent ? (
        <p className="flex items-center gap-2 text-sm text-brand">
          <CheckCircle2 className="h-5 w-5" />
          {tr('Thanks — see you next week!', 'ধন্যবাদ — আগামী সপ্তাহে আবার দেখা হবে!')}
        </p>
      ) : (
        <form onSubmit={submit} className="space-y-5">
          <div>
            <div className="mb-2 text-sm font-medium text-ink-2">{tr('How easy was Sampurna to use? *', 'সম্পূর্ণা ব্যবহার কতটা সহজ ছিল? *')}</div>
            <div className="flex gap-2">
              {[1, 2, 3, 4, 5].map((v) => (
                <button
                  key={v}
                  type="button"
                  aria-pressed={ease === v}
                  onClick={() => setEase(v)}
                  className={cx(
                    'h-12 w-12 rounded-xl border text-lg font-semibold tabular-nums transition',
                    ease === v ? 'border-brand bg-brand-solid text-on-brand' : 'border-line-strong bg-surface text-ink hover:border-brand'
                  )}
                >
                  {num(v, lang)}
                </button>
              ))}
            </div>
            <div className="mt-1 flex w-[17rem] justify-between text-[11px] text-ink-3">
              <span>{tr('Very hard', 'খুব কঠিন')}</span>
              <span>{tr('Very easy', 'খুব সহজ')}</span>
            </div>
          </div>
          <div className="grid gap-5 sm:grid-cols-2">
            <div>
              <div className="mb-2 text-sm font-medium text-ink-2">{tr('Did you cook from the plan?', 'পরিকল্পনা মতো রান্না করেছেন?')}</div>
              <Segmented
                size="lg"
                value={followed}
                options={[
                  ['yes', tr('Yes', 'হ্যাঁ')],
                  ['partly', tr('Partly', 'কিছুটা')],
                  ['no', tr('No', 'না')],
                ]}
                onChange={setFollowed}
              />
            </div>
            <div>
              <div className="mb-2 text-sm font-medium text-ink-2">{tr('Was it within your budget?', 'বাজেটের মধ্যে ছিল?')}</div>
              <Segmented
                size="lg"
                value={affordable}
                options={[
                  ['yes', tr('Yes', 'হ্যাঁ')],
                  ['no', tr('No', 'না')],
                ]}
                onChange={setAffordable}
              />
            </div>
          </div>
          <Field label={tr('What should we improve? (optional)', 'কী উন্নত করা উচিত? (ইচ্ছা হলে)')}>
            <textarea maxLength={500} rows={2} value={comment} onChange={(e) => setComment(e.target.value)} className={cx(inputCls, 'w-full text-base')} />
          </Field>
          <button type="submit" className={cx(btn.primary, 'h-12 px-6')} disabled={!ease}>
            {tr('Send', 'পাঠান')}
          </button>
        </form>
      )}
    </Card>
  )
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-sm font-medium text-ink-2">{label}</span>
      {children}
    </label>
  )
}
