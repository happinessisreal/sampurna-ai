import { ChevronDown, Minus, Plus, Trash2, UserPlus } from 'lucide-react'
import { num } from '../../fmt'
import type { Condition } from '../../api'
import type { Lang } from '../../types'
import { NumberInput, cx } from '../ui'
import { KINDS, MAX_KG, MIN_KG, conditionFor, householdNeed, memberLabel, memberNeed, type Member, type MemberKind } from './household'

/**
 * Step 1 of the planner: who is eating and how much protein they need.
 * `expert` (nutritionist) lists every person with an exact body weight.
 */
export function ProteinAdvisor({
  lang,
  members,
  onChange,
  expert = false,
  sharePct,
  condition = 'none',
}: {
  lang: Lang
  members: Member[]
  onChange: (m: Member[]) => void
  expert?: boolean
  /** Percent of the need that the planned dishes give; left out when protein is limited. */
  sharePct?: number
  /** Health condition of the first person; it changes their protein figure. */
  condition?: Condition
}) {
  const tr = (en: string, bn: string) => (lang === 'bn' ? bn : en)
  const n0 = (v: number) => num(v, lang)
  const need = householdNeed(members, condition)
  const count = (k: MemberKind) => members.filter((m) => m.kind === k).length
  const add = (k: MemberKind) => onChange([...members, { kind: k }])
  const setName = (i: number, name: string) => onChange(members.map((x, j) => (j === i ? { ...x, name } : x)))
  const remove = (k: MemberKind) => {
    const i = members.map((m) => m.kind).lastIndexOf(k)
    if (i >= 0 && members.length > 1) onChange(members.filter((_, j) => j !== i))
  }

  return (
    <div>
      {expert ? (
        <div className="space-y-2">
          {members.map((m, i) => (
            <div key={i} className="flex flex-wrap items-center gap-2 border-b border-line pb-2 last:border-0">
              <input
                value={m.name ?? ''}
                placeholder={memberLabel(members, i, lang)}
                aria-label={tr('Name', 'নাম')}
                onChange={(e) => setName(i, e.target.value)}
                className="h-10 w-full min-w-0 rounded-xl border border-line-strong bg-canvas px-3 text-sm text-ink outline-none placeholder:text-ink-3 focus:border-brand"
              />
              <select
                aria-label={tr('Group', 'দল')}
                value={m.kind}
                onChange={(e) => onChange(members.map((x, j) => (j === i ? { ...x, kind: e.target.value as MemberKind } : x)))}
                className="h-10 min-w-0 flex-1 rounded-xl border border-line-strong bg-canvas px-2 text-sm text-ink"
              >
                {KINDS.map((k) => (
                  <option key={k.kind} value={k.kind}>
                    {tr(k.en, k.bn)}
                  </option>
                ))}
              </select>
              <label className="flex h-10 items-center rounded-xl border border-line-strong bg-canvas px-2 text-sm text-ink-3">
                <NumberInput
                  key={members.length}
                  min={MIN_KG}
                  max={MAX_KG}
                  placeholder="—"
                  aria-label={tr(`Body weight in kg (${MIN_KG}–${MAX_KG})`, `ওজন, কেজি (${n0(MIN_KG)}–${n0(MAX_KG)})`)}
                  value={m.kg}
                  onChange={(kg) => onChange(members.map((x, j) => (j === i ? { ...x, kg } : x)))}
                  className="no-spin w-12 bg-transparent text-right text-ink tabular-nums outline-none"
                />
                <span className="ml-1">{tr('kg', 'কেজি')}</span>
              </label>
              <span className="w-14 text-right text-sm font-medium text-ink tabular-nums">
                {n0(memberNeed(m, conditionFor(members, m, condition)))} {tr('g', 'গ্রা')}
              </span>
              <button
                type="button"
                aria-label={tr('Remove person', 'বাদ দিন')}
                disabled={members.length <= 1}
                onClick={() => onChange(members.filter((_, j) => j !== i))}
                className="p-1 text-ink-3 hover:text-danger disabled:opacity-30"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            </div>
          ))}
          <button
            type="button"
            onClick={() => add('adult')}
            className="inline-flex items-center gap-1.5 text-sm font-medium text-brand hover:underline"
          >
            <UserPlus className="h-4 w-4" />
            {tr('Add person', 'ব্যক্তি যোগ করুন')}
          </button>
        </div>
      ) : (
        <ul className="divide-y divide-line">
          {KINDS.map((k) => {
            const c = count(k.kind)
            return (
              <li key={k.kind} className="flex items-center justify-between gap-3 py-2">
                <div className="min-w-0">
                  <div className={cx('text-sm', c ? 'font-medium text-ink' : 'text-ink-2')}>{tr(k.en, k.bn)}</div>
                  <div className="text-xs text-ink-3">{tr(k.note_en, k.note_bn)}</div>
                </div>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    aria-label={`${tr(k.en, k.bn)} −`}
                    disabled={!c || members.length <= 1}
                    onClick={() => remove(k.kind)}
                    className="flex h-9 w-9 items-center justify-center rounded-full border border-line-strong text-ink-2 hover:border-brand hover:text-brand disabled:opacity-30"
                  >
                    <Minus className="h-4 w-4" />
                  </button>
                  <span className="w-7 text-center text-base font-semibold text-ink tabular-nums">{n0(c)}</span>
                  <button
                    type="button"
                    aria-label={`${tr(k.en, k.bn)} +`}
                    disabled={members.length >= 50}
                    onClick={() => add(k.kind)}
                    className="flex h-9 w-9 items-center justify-center rounded-full border border-line-strong text-ink-2 hover:border-brand hover:text-brand disabled:opacity-30"
                  >
                    <Plus className="h-4 w-4" />
                  </button>
                </div>
              </li>
            )
          })}
        </ul>
      )}
      {!expert && (
        <details className="group mt-2">
          <summary className="flex w-fit cursor-pointer list-none items-center gap-1 text-xs font-medium text-brand [&::-webkit-details-marker]:hidden">
            {tr('Name each person (optional)', 'প্রত্যেকের নাম দিন (ইচ্ছা হলে)')}
            <ChevronDown className="h-3.5 w-3.5 transition group-open:rotate-180" />
          </summary>
          <div className="mt-2 grid grid-cols-2 gap-2">
            {members.map((m, i) => (
              <input
                key={i}
                value={m.name ?? ''}
                placeholder={memberLabel(members, i, lang)}
                aria-label={tr(`Name for ${memberLabel(members, i, lang)}`, `${memberLabel(members, i, lang)}-এর নাম`)}
                onChange={(e) => setName(i, e.target.value)}
                className="h-9 min-w-0 rounded-lg border border-line-strong bg-canvas px-2.5 text-sm text-ink outline-none placeholder:text-ink-3 focus:border-brand"
              />
            ))}
          </div>
        </details>
      )}
      <p className="mt-3 rounded-xl bg-brand-soft px-3.5 py-2.5 text-sm text-ink-2">
        {condition === 'kidney' && members.length === 1
          ? tr('Daily limit: about ', 'দৈনিক সর্বোচ্চ সীমা: প্রায় ')
          : tr(
              `${members.length === 1 ? 'You need' : 'Together you need'} about `,
              `${members.length === 1 ? 'আপনার' : 'সবার মিলে'} দিনে প্রায় `
            )}
        <strong className="font-semibold text-brand">
          {n0(need)} {tr('g of protein a day', 'গ্রাম প্রোটিন')}
        </strong>
        {condition === 'kidney' && members.length === 1 ? tr('.', '।') : tr('. ', ' লাগে। ')}
        {sharePct !== undefined &&
          tr(
            `The planned dishes cover ${sharePct}% of it; rice, vegetables and other food add more.`,
            `পরিকল্পনার পদগুলো তার ${num(sharePct, lang)}% দেবে; ভাত, সবজি ও অন্য খাবার থেকে আরও আসবে।`
          )}
      </p>
    </div>
  )
}
