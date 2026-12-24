import { useEffect, useMemo, useState } from 'react'
import { ChevronLeft, ChevronRight, Copy, Info, Lightbulb, Minus, Pencil, Plus, Search, ShieldCheck, Trash2, UserPlus, X } from 'lucide-react'
import { num } from '../../fmt'
import type { Lang, Section } from '../../types'
import { Card, CardHeader, Chip, FieldLabel, Meter, NumberInput, Segmented, btn, cx, inputCls } from '../ui'
import type { Avoid, FoodGroup, NutrientId } from './foods'
import {
  ITEMS, LOW, MAX_AGE, MIN_AGE, canBePregnant, dailyNeeds, dayKey, gaps, itemById, shiftDay, suggestFoods, sumEntries, weekAverage,
  type Activity, type Entry, type Health, type Item, type Needs, type Profile, type Sex, type Stage, type Totals,
} from './nutrition'

const KEY = 'sampurna.tracker.v1'
const MAX_PEOPLE = 8

interface Person extends Profile {
  id: string
}
interface Store {
  people: Person[]
  current: string
  /** person → day → what was eaten */
  log: Record<string, Record<string, Entry[]>>
}
const EMPTY: Store = { people: [], current: '', log: {} }

/** People entered in the tracker, the current one first. */
export function trackedPeople(): Profile[] {
  const s = load()
  return [...s.people].sort((a, b) => Number(b.id === s.current) - Number(a.id === s.current))
}

function load(): Store {
  try {
    const raw = localStorage.getItem(KEY)
    if (raw) return { ...EMPTY, ...(JSON.parse(raw) as Partial<Store>) }
  } catch {
    /* unreadable storage */
  }
  return EMPTY
}

export const NUTRIENTS: Record<NutrientId, { en: string; bn: string; unit_en: string; unit_bn: string }> = {
  kcal: { en: 'Energy', bn: 'শক্তি', unit_en: 'kcal', unit_bn: 'কিলোক্যালরি' },
  protein: { en: 'Protein', bn: 'প্রোটিন', unit_en: 'g', unit_bn: 'গ্রাম' },
  carbs: { en: 'Carbohydrate', bn: 'শর্করা', unit_en: 'g', unit_bn: 'গ্রাম' },
  fat: { en: 'Fat', bn: 'চর্বি', unit_en: 'g', unit_bn: 'গ্রাম' },
  fibre: { en: 'Fibre', bn: 'আঁশ', unit_en: 'g', unit_bn: 'গ্রাম' },
  iron: { en: 'Iron', bn: 'আয়রন', unit_en: 'mg', unit_bn: 'মি.গ্রা.' },
  zinc: { en: 'Zinc', bn: 'জিংক', unit_en: 'mg', unit_bn: 'মি.গ্রা.' },
  calcium: { en: 'Calcium', bn: 'ক্যালসিয়াম', unit_en: 'mg', unit_bn: 'মি.গ্রা.' },
  vita: { en: 'Vitamin A', bn: 'ভিটামিন এ', unit_en: 'µg', unit_bn: 'মাইক্রোগ্রাম' },
  folate: { en: 'Folate', bn: 'ফোলেট', unit_en: 'µg', unit_bn: 'মাইক্রোগ্রাম' },
  vitc: { en: 'Vitamin C', bn: 'ভিটামিন সি', unit_en: 'mg', unit_bn: 'মি.গ্রা.' },
}
const MAIN: NutrientId[] = ['kcal', 'protein', 'iron', 'calcium', 'vita', 'vitc', 'zinc', 'folate', 'fibre']

const GROUPS: Array<{ id: FoodGroup; en: string; bn: string }> = [
  { id: 'meal', en: 'Dishes', bn: 'পদ' },
  { id: 'grain', en: 'Rice & ruti', bn: 'ভাত ও রুটি' },
  { id: 'dal', en: 'Dal & soya', bn: 'ডাল ও সয়া' },
  { id: 'animal', en: 'Egg, fish, meat', bn: 'ডিম, মাছ, মাংস' },
  { id: 'veg', en: 'Vegetables', bn: 'শাক-সবজি' },
  { id: 'fruit', en: 'Fruit', bn: 'ফল' },
  { id: 'snack', en: 'Milk, snacks, oil', bn: 'দুধ, নাশতা, তেল' },
]
const AVOIDS: Array<{ id: Avoid; en: string; bn: string }> = [
  { id: 'soy', en: 'Soya', bn: 'সয়া' },
  { id: 'peanut', en: 'Peanut', bn: 'চিনাবাদাম' },
  { id: 'milk', en: 'Milk', bn: 'দুধ' },
  { id: 'egg', en: 'Egg', bn: 'ডিম' },
  { id: 'fish', en: 'Fish & shrimp', bn: 'মাছ ও চিংড়ি' },
  { id: 'meat', en: 'Meat', bn: 'মাংস' },
]
const STAGES: Array<{ id: Stage; en: string; bn: string }> = [
  { id: 'none', en: 'Neither', bn: 'কোনোটিই নয়' },
  { id: 'pregnancy_t1', en: 'Pregnant, months 1–3', bn: 'গর্ভবতী, ১–৩ মাস' },
  { id: 'pregnancy_t2', en: 'Pregnant, months 4–6', bn: 'গর্ভবতী, ৪–৬ মাস' },
  { id: 'pregnancy_t3', en: 'Pregnant, months 7–9', bn: 'গর্ভবতী, ৭–৯ মাস' },
  { id: 'breastfeeding', en: 'Breastfeeding', bn: 'বুকের দুধ খাওয়াচ্ছেন' },
]

/** Personal tracker: who, what they ate today, and which nutrients are short. Saved on this phone only. */
export function NutritionTracker({ lang, onNavigate }: { lang: Lang; onNavigate: (s: Section) => void }) {
  const tr = (en: string, bn: string) => (lang === 'bn' ? bn : en)
  const n0 = (v: number, d = 0) => num(v, lang, d)
  const [store, setStore] = useState<Store>(load)
  const [saved, setSaved] = useState(true)
  const [editing, setEditing] = useState<'new' | 'edit' | null>(null)
  const [today, setToday] = useState(() => dayKey(new Date()))
  const [day, setDay] = useState(today)
  const [view, setView] = useState<'day' | 'week'>('day')

  useEffect(() => {
    try {
      localStorage.setItem(KEY, JSON.stringify(store))
      setSaved(true)
    } catch {
      setSaved(false)
    }
  }, [store])

  // The app can stay open overnight on a phone: move on to the new day when it is opened again.
  useEffect(() => {
    const check = () => {
      const now = dayKey(new Date())
      if (now === today) return
      setToday(now)
      setDay((d) => (d === today ? now : d))
    }
    document.addEventListener('visibilitychange', check)
    return () => document.removeEventListener('visibilitychange', check)
  }, [today])

  const person = store.people.find((p) => p.id === store.current) ?? store.people[0]
  const personName = (p: Person) =>
    p.name.trim() || `${tr('Person', 'ব্যক্তি')} ${n0(store.people.findIndex((x) => x.id === p.id) + 1)}`

  if (!person || editing) {
    return (
      <ProfileForm
        key={editing ?? 'first'}
        lang={lang}
        start={editing === 'edit' ? person : undefined}
        onCancel={person ? () => setEditing(null) : undefined}
        onDelete={
          editing === 'edit'
            ? () => {
                if (!window.confirm(tr(`Delete ${personName(person)} and everything logged for them?`, `${personName(person)} এবং তাঁর সব খাবারের হিসাব মুছবেন?`))) return
                setStore((s) => {
                  const people = s.people.filter((p) => p.id !== person.id)
                  const log = { ...s.log }
                  delete log[person.id]
                  return { people, log, current: people[0]?.id ?? '' }
                })
                setEditing(null)
              }
            : undefined
        }
        onSave={(p) => {
          const id = editing === 'edit' ? person.id : `p${Date.now().toString(36)}`
          setStore((s) => ({
            ...s,
            current: id,
            people: editing === 'edit' ? s.people.map((x) => (x.id === id ? { ...p, id } : x)) : [...s.people, { ...p, id }],
          }))
          setEditing(null)
        }}
      />
    )
  }

  const log = store.log[person.id] ?? {}
  const entries = log[day] ?? []
  const setEntries = (next: Entry[]) =>
    setStore((s) => ({ ...s, log: { ...s.log, [person.id]: { ...s.log[person.id], [day]: next.filter((e) => e.n > 0) } } }))
  const add = (id: string, by = 1) =>
    setEntries(
      entries.some((e) => e.id === id)
        ? entries.map((e) => (e.id === id ? { ...e, n: Math.min(20, e.n + by) } : e))
        : [...entries, { id, n: by }]
    )
  const needs = dailyNeeds(person)
  const before = log[shiftDay(day, -1)] ?? []
  const dateText = (key: string, opts: Intl.DateTimeFormatOptions) => {
    const [y, m, d] = key.split('-').map(Number)
    return new Date(y, m - 1, d).toLocaleDateString(lang === 'bn' ? 'bn-BD' : 'en-GB', opts)
  }
  const dayText =
    day === today ? tr('Today', 'আজ') : day === shiftDay(today, -1) ? tr('Yesterday', 'গতকাল') : dateText(day, { weekday: 'long', day: 'numeric', month: 'long' })

  return (
    <div className="mx-auto max-w-4xl space-y-5">
      <div className="flex flex-wrap items-center gap-2">
        {store.people.map((p) => (
          <Chip key={p.id} active={p.id === person.id} onClick={() => setStore((s) => ({ ...s, current: p.id }))}>
            <span className="py-1 text-sm">{personName(p)}</span>
          </Chip>
        ))}
        {store.people.length < MAX_PEOPLE && (
          <button type="button" className={cx(btn.secondary, 'min-h-9')} onClick={() => setEditing('new')}>
            <UserPlus className="h-4 w-4" />
            {tr('Add person', 'আরও একজন')}
          </button>
        )}
        <button type="button" className={cx(btn.secondary, 'min-h-9')} onClick={() => setEditing('edit')}>
          <Pencil className="h-3.5 w-3.5" />
          {tr('Edit details', 'তথ্য বদলান')}
        </button>
      </div>

      {!saved && (
        <Card tone="warn" className="text-sm text-ink-2">
          {tr('This browser is not letting us save. What you log will be lost when you close the page.', 'এই ব্রাউজারে সেভ করা যাচ্ছে না। পাতা বন্ধ করলে হিসাব মুছে যাবে।')}
        </Card>
      )}

      <Segmented
        size="lg"
        value={view}
        onChange={setView}
        options={[
          ['day', tr('Day', 'দিন')],
          ['week', tr('Last 7 days', 'গত ৭ দিন')],
        ]}
      />

      {view === 'day' ? (
        <>
          <div className="flex items-center justify-between gap-2">
            <button type="button" className={cx(btn.secondary, 'h-11 w-11 px-0')} aria-label={tr('Day before', 'আগের দিন')} onClick={() => setDay(shiftDay(day, -1))}>
              <ChevronLeft className="h-5 w-5" />
            </button>
            <h2 className="text-lg font-semibold text-ink" aria-live="polite">{dayText}</h2>
            <button type="button" className={cx(btn.secondary, 'h-11 w-11 px-0')} aria-label={tr('Next day', 'পরের দিন')} disabled={day >= today} onClick={() => setDay(shiftDay(day, 1))}>
              <ChevronRight className="h-5 w-5" />
            </button>
          </div>
          <div className="grid items-start gap-5 lg:grid-cols-2">
            <div className="space-y-5">
              <Eaten lang={lang} entries={entries} onChange={setEntries} copy={!entries.length && before.length ? () => setEntries(before) : undefined} />
              <FoodPicker lang={lang} log={log} avoid={person.avoid} onAdd={(id) => add(id)} />
            </div>
            <div className="space-y-5">
              <Bars lang={lang} title={tr('What this day gave', 'এই দিনে যা পেলেন')} totals={sumEntries(entries)} needs={needs} person={person} entries={entries} />
              {entries.length > 0 && (
                <Advice lang={lang} totals={sumEntries(entries)} needs={needs} person={person} soFar onAdd={(id) => add(id)} />
              )}
            </div>
          </div>
        </>
      ) : (
        <Week lang={lang} log={log} end={shiftDay(today, -1)} needs={needs} person={person} dateText={dateText} onOpen={(d) => { setDay(d); setView('day') }} />
      )}

      <p className="flex items-start gap-2 text-xs leading-relaxed text-ink-3">
        <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-brand" />
        <span>
          {tr(
            'Saved only on this phone; clearing the browser deletes it. These are estimates from typical portions, not a diagnosis. ',
            'শুধু এই ফোনে জমা থাকে; ব্রাউজারের ডেটা মুছলে এটিও মুছে যাবে। এগুলো সাধারণ পরিমাণ ধরে আনুমানিক হিসাব, রোগ নির্ণয় নয়। '
          )}
          <button type="button" className={btn.link} onClick={() => onNavigate('trust')}>
            {tr('How we calculate', 'কীভাবে হিসাব করি')}
          </button>
        </span>
      </p>
    </div>
  )
}

/* ---------- Who ---------- */

function ProfileForm({
  lang, start, onSave, onCancel, onDelete,
}: {
  lang: Lang
  start?: Profile
  onSave: (p: Profile) => void
  onCancel?: () => void
  onDelete?: () => void
}) {
  const tr = (en: string, bn: string) => (lang === 'bn' ? bn : en)
  const [name, setName] = useState(start?.name ?? '')
  const [sex, setSex] = useState<Sex | ''>(start?.sex ?? '')
  const [age, setAge] = useState<number | undefined>(start?.age)
  const [kg, setKg] = useState<number | undefined>(start?.kg)
  const [activity, setActivity] = useState<Activity>(start?.activity ?? 'moderate')
  const [stage, setStage] = useState<Stage>(start?.stage ?? 'none')
  const [health, setHealth] = useState<Health>(start?.health ?? 'none')
  const [avoid, setAvoid] = useState<Avoid[]>(start?.avoid ?? [])
  const ready = sex !== '' && age !== undefined
  const askStage = sex !== '' && age !== undefined && canBePregnant({ sex, age })

  return (
    <Card className="mx-auto max-w-xl">
      <CardHeader
        title={start ? tr('Edit details', 'তথ্য বদলান') : tr('Who is this for?', 'কার জন্য হিসাব?')}
        subtitle={tr('Only sex and age are needed. These details stay on this phone.', 'শুধু লিঙ্গ ও বয়স দিলেই হবে। এসব তথ্য এই ফোনেই থাকে।')}
      />
      <form
        className="space-y-5"
        onSubmit={(e) => {
          e.preventDefault()
          if (sex === '' || age === undefined) return
          onSave({ name: name.trim(), sex, age, kg, activity, stage: askStage ? stage : 'none', health, avoid })
        }}
      >
        <label className="block">
          <FieldLabel>{tr('Name (optional)', 'নাম (ঐচ্ছিক)')}</FieldLabel>
          <input className={cx(inputCls, 'h-11 w-full')} maxLength={40} value={name} onChange={(e) => setName(e.target.value)} />
        </label>
        <div>
          <FieldLabel>{tr('Sex', 'লিঙ্গ')}</FieldLabel>
          <Segmented<Sex | ''> size="lg" value={sex} onChange={setSex} options={[['female', tr('Female', 'নারী')], ['male', tr('Male', 'পুরুষ')]]} />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <label className="block">
            <FieldLabel>{tr('Age (years)', 'বয়স (বছর)')}</FieldLabel>
            <NumberInput className={cx(inputCls, 'h-11 w-full')} min={MIN_AGE} max={MAX_AGE} value={age} onChange={(v) => setAge(v === undefined ? undefined : Math.floor(v))} />
          </label>
          <label className="block">
            <FieldLabel>{tr('Weight in kg (optional)', 'ওজন, কেজি (ঐচ্ছিক)')}</FieldLabel>
            <NumberInput className={cx(inputCls, 'h-11 w-full')} min={10} max={200} value={kg} onChange={setKg} />
          </label>
        </div>
        <p className="-mt-3 text-xs text-ink-3">
          {tr('For ages 2 and over. Without a weight we use the average for the age.', '২ বছর বা তার বেশি বয়সের জন্য। ওজন না দিলে বয়সের গড় ওজন ধরা হয়।')}
        </p>
        <div>
          <FieldLabel>{tr('Daily activity', 'দৈনিক পরিশ্রম')}</FieldLabel>
          <Segmented
            size="lg"
            value={activity}
            onChange={setActivity}
            options={[
              ['light', tr('Mostly sitting', 'বেশি বসে')],
              ['moderate', tr('On my feet', 'হাঁটাচলা')],
              ['heavy', tr('Hard labour', 'ভারী কাজ')],
            ]}
          />
        </div>
        {askStage && (
          <label className="block">
            <FieldLabel>{tr('Pregnant or breastfeeding?', 'গর্ভবতী বা বুকের দুধ খাওয়াচ্ছেন?')}</FieldLabel>
            <select className={cx(inputCls, 'h-11 w-full')} value={stage} onChange={(e) => setStage(e.target.value as Stage)}>
              {STAGES.map((s) => (
                <option key={s.id} value={s.id}>{tr(s.en, s.bn)}</option>
              ))}
            </select>
          </label>
        )}
        <label className="block">
          <FieldLabel>{tr('Health condition', 'স্বাস্থ্যগত অবস্থা')}</FieldLabel>
          <select className={cx(inputCls, 'h-11 w-full')} value={health} onChange={(e) => setHealth(e.target.value as Health)}>
            <option value="none">{tr('None that affects food', 'খাবারে বাধা নেই')}</option>
            <option value="kidney">{tr('Kidney disease', 'কিডনি রোগ')}</option>
            <option value="other">{tr('Diabetes or another condition', 'ডায়াবেটিস বা অন্য রোগ')}</option>
          </select>
        </label>
        <div>
          <FieldLabel>{tr('Allergies or foods to avoid', 'অ্যালার্জি বা যা খান না')}</FieldLabel>
          <div className="flex flex-wrap gap-2">
            {AVOIDS.map((a) => (
              <Chip key={a.id} activeTone="danger" active={avoid.includes(a.id)} onClick={() => setAvoid((v) => (v.includes(a.id) ? v.filter((x) => x !== a.id) : [...v, a.id]))}>
                <span className="py-1 text-sm">{tr(a.en, a.bn)}</span>
              </Chip>
            ))}
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <button type="submit" className={cx(btn.primary, 'h-11 flex-1')} disabled={!ready}>
            {start ? tr('Save', 'সেভ করুন') : tr('Start tracking', 'হিসাব শুরু করুন')}
          </button>
          {onCancel && (
            <button type="button" className={cx(btn.secondary, 'h-11')} onClick={onCancel}>{tr('Cancel', 'বাতিল')}</button>
          )}
          {onDelete && (
            <button type="button" className={cx(btn.secondary, 'h-11 hover:border-danger hover:text-danger')} onClick={onDelete}>
              <Trash2 className="h-4 w-4" />
              {tr('Delete', 'মুছুন')}
            </button>
          )}
        </div>
      </form>
    </Card>
  )
}

/* ---------- What was eaten ---------- */

/** "1.5 plates" reads badly in both languages, so the count stands before the plain unit: "1½ × plate". */
const count = (n: number, lang: Lang) => (n % 1 ? `${n >= 1 ? num(Math.floor(n), lang) : ''}½` : num(n, lang))

function Eaten({ lang, entries, onChange, copy }: { lang: Lang; entries: Entry[]; onChange: (e: Entry[]) => void; copy?: () => void }) {
  const tr = (en: string, bn: string) => (lang === 'bn' ? bn : en)
  const step = (id: string, by: number) => onChange(entries.map((e) => (e.id === id ? { ...e, n: Math.min(20, Math.max(0, e.n + by)) } : e)))
  return (
    <Card>
      <CardHeader title={tr('Eaten', 'যা খেয়েছেন')} />
      {entries.length === 0 ? (
        <div className="space-y-3 text-sm text-ink-2">
          <p>{tr('Nothing yet. Tap what you ate in the list below.', 'এখনো কিছু নেই। নিচের তালিকা থেকে যা খেয়েছেন চাপুন।')}</p>
          {copy && (
            <button type="button" className={cx(btn.secondary, 'min-h-11')} onClick={copy}>
              <Copy className="h-4 w-4" />
              {tr('Same as the day before', 'আগের দিনের মতোই')}
            </button>
          )}
        </div>
      ) : (
        <ul className="divide-y divide-line">
          {entries.map((e) => {
            const item = itemById.get(e.id)
            if (!item) return null
            const name = tr(item.en, item.bn)
            return (
              <li key={e.id} className="flex items-center gap-3 py-2.5">
                <span className="text-2xl leading-none" aria-hidden>{item.emoji}</span>
                <div className="min-w-0 flex-1">
                  <div className="text-sm font-medium text-ink">{name}</div>
                  <div className="text-xs text-ink-3">
                    {count(e.n, lang)} × {tr(item.unit_en, item.unit_bn)} · {num(item.serving.kcal * e.n, lang)} {tr('kcal', 'কিলোক্যালরি')}
                  </div>
                </div>
                <button type="button" className="flex h-10 w-10 items-center justify-center rounded-xl border border-line-strong text-ink-2" aria-label={tr(`Less ${name}`, `${name} কমান`)} onClick={() => step(e.id, -0.5)}>
                  {e.n <= 0.5 ? <X className="h-4 w-4" /> : <Minus className="h-4 w-4" />}
                </button>
                <button type="button" className="flex h-10 w-10 items-center justify-center rounded-xl border border-line-strong text-ink-2" aria-label={tr(`More ${name}`, `${name} বাড়ান`)} onClick={() => step(e.id, 0.5)}>
                  <Plus className="h-4 w-4" />
                </button>
              </li>
            )
          })}
        </ul>
      )}
    </Card>
  )
}

function FoodPicker({ lang, log, avoid, onAdd }: { lang: Lang; log: Record<string, Entry[]>; avoid: Avoid[]; onAdd: (id: string) => void }) {
  const tr = (en: string, bn: string) => (lang === 'bn' ? bn : en)
  const [group, setGroup] = useState<FoodGroup>('meal')
  const [q, setQ] = useState('')
  const [added, setAdded] = useState<string | null>(null)
  const [all, setAll] = useState(false)

  /** What this person logs most often, for one-tap logging. */
  const usual = useMemo(() => {
    const seen = new Map<string, number>()
    for (const day of Object.values(log)) for (const e of day) seen.set(e.id, (seen.get(e.id) ?? 0) + 1)
    return [...seen].filter(([, c]) => c >= 2).sort((a, b) => b[1] - a[1]).slice(0, 5).flatMap(([id]) => itemById.get(id) ?? [])
  }, [log])

  const word = q.trim().toLowerCase().normalize('NFC')
  const found = word
    ? ITEMS.filter((i) => i.en.toLowerCase().includes(word) || i.bn.normalize('NFC').includes(word))
    : ITEMS.filter((i) => i.group === group)
  const FIRST = 6
  const shown = all ? found : found.slice(0, FIRST)
  const pick = (i: Item) => {
    onAdd(i.id)
    setAdded(i.id)
  }
  useEffect(() => {
    if (!added) return
    const t = setTimeout(() => setAdded(null), 1800)
    return () => clearTimeout(t)
  }, [added])

  return (
    <Card>
      <CardHeader title={tr('Add food', 'খাবার যোগ করুন')} subtitle={tr('One tap adds one serving.', 'একবার চাপলে এক পরিবেশন যোগ হয়।')} />
      {usual.length > 0 && (
        <div className="mb-4">
          <FieldLabel>{tr('You often eat', 'আপনি প্রায়ই খান')}</FieldLabel>
          <div className="flex flex-wrap gap-2">
            {usual.map((i) => (
              <Chip key={i.id} onClick={() => pick(i)}>
                <span className="py-1 text-sm">{i.emoji} {tr(i.en, i.bn)}</span>
              </Chip>
            ))}
          </div>
        </div>
      )}
      <label className="relative mb-3 block">
        <span className="sr-only">{tr('Search foods', 'খাবার খুঁজুন')}</span>
        <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-ink-3" />
        <input className={cx(inputCls, 'h-11 w-full pl-9')} value={q} onChange={(e) => setQ(e.target.value)} placeholder={tr('Search: egg, dal, shak…', 'খুঁজুন: ডিম, ডাল, শাক…')} />
      </label>
      {!word && (
        <div className="mb-3 flex flex-wrap gap-2">
          {GROUPS.map((g) => (
            <Chip key={g.id} active={g.id === group} onClick={() => { setGroup(g.id); setAll(false) }}>
              <span className="py-0.5">{tr(g.en, g.bn)}</span>
            </Chip>
          ))}
        </div>
      )}
      <ul className="divide-y divide-line">
        {shown.map((i) => (
          <li key={i.id}>
            <button type="button" onClick={() => pick(i)} className="flex min-h-12 w-full items-center gap-3 rounded-lg px-1 py-2 text-left transition hover:bg-muted">
              <span className="text-2xl leading-none" aria-hidden>{i.emoji}</span>
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-medium text-ink">{tr(i.en, i.bn)}</span>
                <span className="block text-xs text-ink-3">
                  {num(1, lang)} {tr(i.unit_en, i.unit_bn)}
                  {/* Dishes are listed without their water, so a weight would mislead. */}
                  {i.group === 'meal' ? '' : `, ${num(i.grams, lang)} ${tr('g', 'গ্রাম')}`}
                  {i.avoid.some((a) => avoid.includes(a)) && (
                    <span className="font-medium text-danger-ink"> · {tr('on your avoid list', 'আপনার বাদ দেওয়া খাবার')}</span>
                  )}
                </span>
              </span>
              <span className="text-xs font-semibold text-brand" aria-live="polite">
                {added === i.id ? tr('Added', 'যোগ হয়েছে') : <Plus className="h-5 w-5" aria-hidden />}
              </span>
            </button>
          </li>
        ))}
        {shown.length === 0 && (
          <li className="py-4 text-sm text-ink-2">
            {tr('Not in our list yet. Choose the closest food.', 'তালিকায় এখনো নেই। কাছাকাছি কোনো খাবার বেছে নিন।')}
          </li>
        )}
      </ul>
      {found.length > shown.length && (
        <button type="button" className={cx(btn.secondary, 'mt-3 min-h-11 w-full')} onClick={() => setAll(true)}>
          {tr(`Show all ${found.length}`, `সব ${num(found.length, lang)}টি দেখুন`)}
        </button>
      )}
    </Card>
  )
}

/* ---------- Results ---------- */

function Bars({ lang, title, subtitle, totals, needs, person, entries }: { lang: Lang; title: string; subtitle?: string; totals: Totals; needs: Needs; person: Profile; entries: Entry[] }) {
  const tr = (en: string, bn: string) => (lang === 'bn' ? bn : en)
  const digits = (k: NutrientId) => (k === 'iron' || k === 'zinc' ? 1 : 0)
  const amount = (k: NutrientId) => {
    const u = NUTRIENTS[k]
    const need = needs[k]
    const got = num(totals[k], lang, digits(k))
    return need ? `${got} / ${num(need, lang, need % 1 ? 1 : 0)} ${tr(u.unit_en, u.unit_bn)}` : `${got} ${tr(u.unit_en, u.unit_bn)}`
  }
  const partly = [...new Set(entries.flatMap((e) => itemById.get(e.id)?.unmeasured ?? []))]
  const pregnant = person.stage.startsWith('pregnancy') && canBePregnant(person)
  return (
    <Card>
      <CardHeader title={title} subtitle={subtitle} />
      {person.health === 'kidney' && (
        <p className="mb-4 rounded-xl bg-warn-soft p-3 text-sm text-warn-ink">
          {tr(
            'With kidney disease the usual targets can be harmful, so we show amounts only. Ask your doctor or dietitian for your daily limits.',
            'কিডনি রোগে সাধারণ লক্ষ্যমাত্রা ক্ষতিকর হতে পারে, তাই এখানে শুধু পরিমাণ দেখানো হচ্ছে। দৈনিক সীমা চিকিৎসক বা পুষ্টিবিদের কাছ থেকে জেনে নিন।'
          )}
        </p>
      )}
      {person.health === 'other' && (
        <p className="mb-4 rounded-xl bg-warn-soft p-3 text-sm text-warn-ink">
          {tr('These targets are for healthy people. Follow your doctor’s advice where it differs.', 'এই লক্ষ্যমাত্রা সুস্থ মানুষের জন্য। চিকিৎসকের পরামর্শ ভিন্ন হলে সেটিই মানুন।')}
        </p>
      )}
      <div className="space-y-3.5">
        {MAIN.map((k) =>
          needs[k] ? (
            <Meter key={k} label={tr(NUTRIENTS[k].en, NUTRIENTS[k].bn)} value={amount(k)} pct={(totals[k] / needs[k]!) * 100} good={LOW * 100} />
          ) : (
            <Plain key={k} label={tr(NUTRIENTS[k].en, NUTRIENTS[k].bn)} value={amount(k)} />
          )
        )}
        {(['carbs', 'fat'] as const).map((k) => (
          <Plain key={k} label={tr(NUTRIENTS[k].en, NUTRIENTS[k].bn)} value={amount(k)} />
        ))}
      </div>
      {pregnant && person.health !== 'kidney' && (
        <p className="mt-4 text-sm text-ink-2">
          {tr(
            'Iron in pregnancy: food alone is rarely enough, so iron tablets are advised. Ask your health worker.',
            'গর্ভাবস্থায় আয়রন: শুধু খাবারে সাধারণত যথেষ্ট হয় না, তাই আয়রন ট্যাবলেট খাওয়ার পরামর্শ দেওয়া হয়। স্বাস্থ্যকর্মীর সাথে কথা বলুন।'
          )}
        </p>
      )}
      {partly.length > 0 && (
        <p className="mt-4 text-xs text-ink-3">
          {tr('Some foods have no measured value for: ', 'কিছু খাবারে এগুলোর মাপা তথ্য নেই: ')}
          {partly.map((k) => tr(NUTRIENTS[k].en, NUTRIENTS[k].bn)).join(', ')}
          {tr('. The real amount may be a little higher.', '। আসল পরিমাণ একটু বেশি হতে পারে।')}
        </p>
      )}
    </Card>
  )
}

function Plain({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-baseline justify-between gap-2 text-sm">
      <span className="text-ink-2">{label}</span>
      <span className="font-medium text-ink tabular-nums">{value}</span>
    </div>
  )
}

function Advice({ lang, totals, needs, person, soFar, onAdd }: { lang: Lang; totals: Totals; needs: Needs; person: Profile; soFar?: boolean; onAdd?: (id: string) => void }) {
  const tr = (en: string, bn: string) => (lang === 'bn' ? bn : en)
  if (person.health === 'kidney') return null
  const low = gaps(totals, needs)
  if (!low.length)
    return (
      <Card tone="brand" className="text-sm font-medium text-ink">
        {tr('Nothing we track is low. Keep going.', 'আমরা যা হিসাব করি তার কোনোটিই কম নেই। এভাবেই চলুক।')}
      </Card>
    )
  return (
    <Card tone="brand">
      <CardHeader
        icon={Lightbulb}
        title={soFar ? tr('Still low so far', 'এখনো কম আছে') : tr('Low over these days', 'এই কয়দিনে কম')}
        subtitle={tr('Share of a day’s need in one serving', 'এক পরিবেশনে দৈনিক চাহিদার কত ভাগ')}
      />
      <div className="space-y-4">
        {low.slice(0, 4).map((k) => (
          <div key={k}>
            <div className="mb-1.5 text-sm font-semibold text-ink">{tr(NUTRIENTS[k].en, NUTRIENTS[k].bn)}</div>
            <div className="flex flex-wrap gap-2">
              {suggestFoods(k, needs, person.avoid).map(({ item, pct }) => {
                const text = `${item.emoji} ${tr(item.en, item.bn)} · ${pct >= 100 ? tr('a full day', 'পুরো দিনের') : `${num(pct, lang)}%`}`
                return onAdd ? (
                  <Chip key={item.id} onClick={() => onAdd(item.id)} title={tr('Tap if you ate it', 'খেয়ে থাকলে চাপুন')}>
                    <span className="py-1 text-sm">{text}</span>
                  </Chip>
                ) : (
                  <span key={item.id} className="rounded-full border border-line bg-surface px-3 py-1.5 text-sm text-ink">{text}</span>
                )
              })}
            </div>
            {k === 'iron' && (
              <p className="mt-2 text-xs text-ink-2">
                {tr('Lemon or guava with the meal helps the body take in iron. Have tea an hour or more after eating.', 'খাবারের সাথে লেবু বা পেয়ারা খেলে আয়রন ভালো শোষিত হয়। চা খান খাওয়ার অন্তত এক ঘণ্টা পরে।')}
              </p>
            )}
          </div>
        ))}
        {onAdd && <p className="text-xs text-ink-3">{tr('Tap a food only if you ate it: it is added to the day.', 'খেয়ে থাকলে তবেই চাপুন: খাবারটি দিনের হিসাবে যোগ হবে।')}</p>}
      </div>
    </Card>
  )
}

function Week({ lang, log, end, needs, person, dateText, onOpen }: {
  lang: Lang
  log: Record<string, Entry[]>
  end: string
  needs: Needs
  person: Profile
  dateText: (key: string, opts: Intl.DateTimeFormatOptions) => string
  onOpen: (day: string) => void
}) {
  const tr = (en: string, bn: string) => (lang === 'bn' ? bn : en)
  const { days, logged, avg } = weekAverage(log, end)
  const NEEDED = 3
  return (
    <div className="grid items-start gap-5 lg:grid-cols-2">
      <div className="space-y-5">
        <Card>
          <CardHeader title={tr('Days logged', 'যেসব দিনের হিসাব আছে')} subtitle={tr('Tap a day to open it. Today counts once it is over.', 'দিন চাপলে সেটি খুলবে। আজকের হিসাব ধরা হবে দিন শেষ হলে।')} />
          <div className="grid grid-cols-7 gap-1.5">
            {days.map((d) => (
              <button
                key={d}
                type="button"
                onClick={() => onOpen(d)}
                aria-label={`${dateText(d, { weekday: 'long', day: 'numeric', month: 'long' })}: ${log[d]?.length ? tr('logged', 'হিসাব আছে') : tr('nothing logged', 'হিসাব নেই')}`}
                className={cx('flex h-14 flex-col items-center justify-center rounded-xl border text-xs', log[d]?.length ? 'border-brand/50 bg-brand-soft font-semibold text-brand' : 'border-line bg-canvas text-ink-3')}
              >
                <span>{dateText(d, { weekday: 'short' })}</span>
                <span className="text-sm tabular-nums">{dateText(d, { day: 'numeric' })}</span>
              </button>
            ))}
          </div>
        </Card>
        {logged < NEEDED ? (
          <Card className="flex items-start gap-3 text-sm text-ink-2">
            <Info className="mt-0.5 h-5 w-5 shrink-0 text-brand" />
            {tr(
              `Log at least ${NEEDED} full days to see what is usually low. One day says little.`,
              `সাধারণত কী কম থাকে তা জানতে অন্তত ${num(NEEDED, lang)} দিনের হিসাব দিন। এক দিনে বোঝা যায় না।`
            )}
          </Card>
        ) : (
          <Advice lang={lang} totals={avg} needs={needs} person={person} />
        )}
      </div>
      {logged > 0 && (
        <Bars
          lang={lang}
          title={tr('Average per logged day', 'হিসাব রাখা দিনের গড়')}
          subtitle={tr(`${logged} of 7 days`, `৭ দিনের মধ্যে ${num(logged, lang)} দিন`)}
          totals={avg}
          needs={needs}
          person={person}
          entries={days.flatMap((d) => log[d] ?? [])}
        />
      )}
    </div>
  )
}
