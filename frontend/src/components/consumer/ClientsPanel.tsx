import { useEffect, useRef, useState } from 'react'
import { MessageSquareText, Plus, Trash2, UserRound } from 'lucide-react'
import { community, type ClientRecord } from '../../api'
import { num } from '../../fmt'
import type { Ingredient, Lang } from '../../types'
import { Badge, Card, CardHeader, Skeleton, btn, cx, inputCls } from '../ui'
import { CLIENT_KEY, CONDITIONS, DEFAULT_PLAN, type Plan } from './household'
import { MealPlanner } from './MealPlanner'

const BRAND_KEY = 'sampurna.nutritionist'

/** Nutritionist workspace: client list (stored on the server), notes, and each client's plan. */
export function ClientsPanel({
  lang,
  ingredients,
  baselines,
}: {
  lang: Lang
  ingredients: Ingredient[]
  baselines: Ingredient[]
}) {
  const tr = (en: string, bn: string) => (lang === 'bn' ? bn : en)
  const [clients, setClients] = useState<ClientRecord[] | null>(null)
  const [active, setActive] = useState<string | null>(null)
  const [offline, setOffline] = useState(false)
  const [newName, setNewName] = useState('')
  const [brand, setBrand] = useState<{ name: string; clinic: string }>(() => {
    try {
      return { name: '', clinic: '', ...JSON.parse(localStorage.getItem(BRAND_KEY) ?? '{}') }
    } catch {
      return { name: '', clinic: '' }
    }
  })
  const saveTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)

  useEffect(() => {
    community
      .clients()
      .then((c) => {
        setClients(c)
        setActive((a) => a ?? c[0]?.id ?? null)
      })
      .catch(() => {
        setOffline(true)
        setClients([])
      })
  }, [])

  useEffect(() => {
    try {
      localStorage.setItem(BRAND_KEY, JSON.stringify(brand))
    } catch {
      /* ignore */
    }
  }, [brand])

  const current = clients?.find((c) => c.id === active) ?? null

  const save = (c: ClientRecord, patch: Partial<ClientRecord>) => {
    const next = { ...c, ...patch }
    setClients((list) => list?.map((x) => (x.id === c.id ? next : x)) ?? null)
    clearTimeout(saveTimer.current)
    saveTimer.current = setTimeout(() => {
      community
        .updateClient(c.id, { name: next.name, notes: next.notes, condition: next.condition, plan: next.plan })
        .catch(() => setOffline(true))
    }, 800)
  }

  const add = async () => {
    const name = newName.trim()
    if (!name) return
    try {
      const c = await community.createClient({ name, notes: '', condition: 'none', plan: { ...DEFAULT_PLAN, members: [{ kind: 'adult', name }] } })
      setClients((l) => [c, ...(l ?? [])])
      setActive(c.id)
      setNewName('')
    } catch {
      setOffline(true)
    }
  }

  const remove = async (c: ClientRecord) => {
    if (!window.confirm(tr(`Delete ${c.name} and their plan?`, `${c.name} ও তার পরিকল্পনা মুছবেন?`))) return
    await community.deleteClient(c.id).catch(() => undefined)
    setClients((l) => l?.filter((x) => x.id !== c.id) ?? null)
    setActive((a) => (a === c.id ? null : a))
  }

  const printHeader = [
    brand.name && tr(`Prepared by ${brand.name}`, `প্রস্তুতকারী: ${brand.name}`),
    brand.clinic,
    current && tr(`for ${current.name}`, `${current.name}-এর জন্য`),
  ]
    .filter(Boolean)
    .join(' · ')

  return (
    <div className="space-y-6">
      <div className="no-print grid gap-6 lg:grid-cols-12">
        <Card className="lg:col-span-8">
          <CardHeader icon={UserRound} title={tr('Clients', 'ক্লায়েন্ট')} subtitle={tr('Saved on this server for the pilot.', 'পাইলটের জন্য এই সার্ভারে সংরক্ষিত।')} />
          {offline && (
            <p className="mb-3 text-xs text-warn-ink">
              {tr('Could not reach the client list; plans are kept on this device only.', 'ক্লায়েন্ট তালিকায় পৌঁছানো যায়নি; পরিকল্পনা শুধু এই ডিভাইসে থাকবে।')}
            </p>
          )}
          {!clients ? (
            <Skeleton className="h-20" />
          ) : (
            <div className="flex flex-wrap gap-2">
              {clients.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => setActive(c.id)}
                  className={cx(
                    'inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-sm transition',
                    c.id === active ? 'border-brand bg-brand-soft font-medium text-brand' : 'border-line-strong text-ink-2 hover:border-brand'
                  )}
                >
                  {c.name}
                  {c.condition !== 'none' && (
                    <Badge tone="warn" size="sm">
                      {tr(CONDITIONS.find((x) => x.id === c.condition)!.en, CONDITIONS.find((x) => x.id === c.condition)!.bn)}
                    </Badge>
                  )}
                </button>
              ))}
              <form
                className="flex items-center gap-2"
                onSubmit={(e) => {
                  e.preventDefault()
                  add()
                }}
              >
                <input
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  placeholder={tr('New client name', 'নতুন ক্লায়েন্টের নাম')}
                  aria-label={tr('New client name', 'নতুন ক্লায়েন্টের নাম')}
                  className={cx(inputCls, 'h-9 w-44 py-1')}
                />
                <button type="submit" className={btn.secondary} disabled={!newName.trim()}>
                  <Plus className="h-3.5 w-3.5" />
                  {tr('Add', 'যোগ')}
                </button>
              </form>
            </div>
          )}
          {current && (
            <div className="mt-4 grid gap-3 border-t border-line pt-4 sm:grid-cols-[1fr_auto]">
              <textarea
                value={current.notes}
                onChange={(e) => save(current, { notes: e.target.value })}
                placeholder={tr('Notes: diet history, goals, follow-up date…', 'নোট: খাদ্যাভ্যাস, লক্ষ্য, ফলো-আপের তারিখ…')}
                rows={2}
                className={cx(inputCls, 'w-full resize-y')}
              />
              <button type="button" onClick={() => remove(current)} className={cx(btn.secondary, 'self-start')}>
                <Trash2 className="h-3.5 w-3.5" />
                {tr('Delete client', 'ক্লায়েন্ট মুছুন')}
              </button>
            </div>
          )}
        </Card>
        <Card className="lg:col-span-4">
          <CardHeader title={tr('On printouts', 'প্রিন্টে দেখাবে')} size="sm" />
          <div className="space-y-2">
            <input
              value={brand.name}
              onChange={(e) => setBrand({ ...brand, name: e.target.value })}
              placeholder={tr('Your name', 'আপনার নাম')}
              aria-label={tr('Your name', 'আপনার নাম')}
              className={cx(inputCls, 'w-full')}
            />
            <input
              value={brand.clinic}
              onChange={(e) => setBrand({ ...brand, clinic: e.target.value })}
              placeholder={tr('Clinic or organisation', 'ক্লিনিক বা প্রতিষ্ঠান')}
              aria-label={tr('Clinic or organisation', 'ক্লিনিক বা প্রতিষ্ঠান')}
              className={cx(inputCls, 'w-full')}
            />
            <p className="text-xs text-ink-3">{tr('Use “Export plan”, then “Save as PDF”.', '“পরিকল্পনা এক্সপোর্ট” চেপে “PDF হিসেবে সংরক্ষণ” বাছুন।')}</p>
          </div>
        </Card>
      </div>

      {current ? (
        <MealPlanner
          key={current.id}
          lang={lang}
          ingredients={ingredients}
          baselines={baselines}
          view="all"
          storageKey={`${CLIENT_KEY}.${current.id}`}
          expert
          initialPlan={{ ...DEFAULT_PLAN, ...(current.plan as Partial<Plan>) }}
          onPlanChange={(p) => {
            if (JSON.stringify(p) !== JSON.stringify(current.plan)) save(current, { plan: p as unknown as Record<string, unknown>, condition: p.condition })
          }}
          printHeader={printHeader}
        />
      ) : (
        <MealPlanner lang={lang} ingredients={ingredients} baselines={baselines} view="all" storageKey={CLIENT_KEY} expert printHeader={printHeader} />
      )}

      <PilotFeedback lang={lang} />
    </div>
  )
}

/** What pilot families said about each dish. */
function PilotFeedback({ lang }: { lang: Lang }) {
  const tr = (en: string, bn: string) => (lang === 'bn' ? bn : en)
  const [data, setData] = useState<Awaited<ReturnType<typeof community.feedbackSummary>> | null>(null)
  useEffect(() => {
    community.feedbackSummary().then(setData).catch(() => setData(null))
  }, [])
  if (!data || !data.dishes.length) return null
  const REASONS: Record<string, [string, string]> = {
    cost: ['Too expensive', 'বেশি দাম'],
    taste: ['Taste', 'স্বাদ'],
    availability: ["Couldn't find food", 'খাবার পাওয়া যায়নি'],
    time: ['Takes too long', 'অনেক সময়'],
    other: ['Other', 'অন্যান্য'],
  }
  return (
    <Card className="no-print">
      <CardHeader icon={MessageSquareText} title={tr('Pilot feedback', 'পাইলট মতামত')} subtitle={tr('What families said after cooking each dish.', 'রান্নার পর পরিবারগুলো যা বলেছে।')} />
      <ul className="divide-y divide-line text-sm">
        {data.dishes.map((d) => (
          <li key={d.dish} className="flex items-center justify-between py-2">
            <span className="text-ink">{d.dish}</span>
            <span className="tabular-nums text-ink-2">
              👍 {num(d.up, lang)} · 👎 {num(d.down, lang)}
            </span>
          </li>
        ))}
      </ul>
      {Object.keys(data.reasons).length > 0 && (
        <div className="mt-3 flex flex-wrap gap-2">
          {Object.entries(data.reasons).map(([r, n]) => (
            <Badge key={r} tone="neutral">
              {tr(REASONS[r]?.[0] ?? r, REASONS[r]?.[1] ?? r)}: {num(n, lang)}
            </Badge>
          ))}
        </div>
      )}
    </Card>
  )
}
