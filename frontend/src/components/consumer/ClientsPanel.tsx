import { useEffect, useRef, useState } from 'react'
import { KeyRound, Lock, MessageSquareText, Plus, Trash2, UserRound } from 'lucide-react'
import { clientList, community, type ClientRecord } from '../../api'
import { num } from '../../fmt'
import type { Ingredient, Lang } from '../../types'
import { Badge, Card, CardHeader, Skeleton, btn, cx, inputCls } from '../ui'
import { CLIENT_KEY, CONDITIONS, DEFAULT_PLAN, type Plan } from './household'
import { MealPlanner } from './MealPlanner'

const BRAND_KEY = 'sampurna.nutritionist'
const WORKSPACE_KEY = 'sampurna.workspaceKey'

/** Nutritionist workspace: client list (stored on the server, opened by a private key), notes, and each client's plan. */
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
  const [wsKey, setWsKey] = useState(() => {
    try {
      return localStorage.getItem(WORKSPACE_KEY) ?? ''
    } catch {
      return ''
    }
  })
  const [keyInput, setKeyInput] = useState('')
  const [keyError, setKeyError] = useState<string | null>(null)
  const [showKey, setShowKey] = useState(false)
  const [newName, setNewName] = useState('')
  const [brand, setBrand] = useState<{ name: string; clinic: string }>(() => {
    try {
      return { name: '', clinic: '', ...JSON.parse(localStorage.getItem(BRAND_KEY) ?? '{}') }
    } catch {
      return { name: '', clinic: '' }
    }
  })
  const saveTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const pending = useRef<ClientRecord | null>(null)

  const rememberKey = (key: string) => {
    try {
      if (key) localStorage.setItem(WORKSPACE_KEY, key)
      else localStorage.removeItem(WORKSPACE_KEY)
    } catch {
      /* storage unavailable: the key lasts until the page closes */
    }
    setWsKey(key)
  }

  useEffect(() => {
    if (!wsKey) return
    let live = true
    clientList
      .list(wsKey)
      .then((c) => {
        if (!live) return
        setOffline(false)
        setClients(c)
        setActive((a) => a ?? c[0]?.id ?? null)
      })
      .catch((e: Error) => {
        if (!live) return
        if (e.message.startsWith('HTTP 401')) {
          setKeyError(tr('This key does not open a client list. Check it and try again.', 'এই চাবি দিয়ে কোনো তালিকা খোলে না। দেখে আবার চেষ্টা করুন।'))
          setKeyInput(wsKey)
          rememberKey('')
          return
        }
        setOffline(true)
        setClients([])
      })
    return () => {
      live = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [wsKey])

  const openNew = async () => {
    setKeyError(null)
    try {
      const { key } = await clientList.open()
      setShowKey(true)
      rememberKey(key)
    } catch {
      setKeyError(tr('Could not reach the server. Please try again.', 'সার্ভারে পৌঁছানো যায়নি। আবার চেষ্টা করুন।'))
    }
  }

  /** Close the list on this device: forget the key and the client plans kept in this browser. */
  const lock = () => {
    if (!window.confirm(tr('Close this client list on this device? You will need your key to open it again.', 'এই ডিভাইসে তালিকাটি বন্ধ করবেন? আবার খুলতে চাবি লাগবে।'))) return
    flush()
    try {
      for (const k of Object.keys(localStorage)) if (k.startsWith(`${CLIENT_KEY}.`)) localStorage.removeItem(k)
    } catch {
      /* ignore */
    }
    setClients(null)
    setActive(null)
    setShowKey(false)
    setKeyInput('')
    rememberKey('')
  }

  useEffect(() => {
    try {
      localStorage.setItem(BRAND_KEY, JSON.stringify(brand))
    } catch {
      /* ignore */
    }
  }, [brand])

  const current = clients?.find((c) => c.id === active) ?? null

  const flush = () => {
    clearTimeout(saveTimer.current)
    const c = pending.current
    pending.current = null
    if (c)
      clientList
        .update(wsKey, c.id, { name: c.name, notes: c.notes, condition: c.condition, plan: c.plan })
        .catch(() => setOffline(true))
  }

  const save = (c: ClientRecord, patch: Partial<ClientRecord>) => {
    const next = { ...c, ...patch }
    setClients((list) => list?.map((x) => (x.id === c.id ? next : x)) ?? null)
    if (pending.current && pending.current.id !== c.id) flush()
    clearTimeout(saveTimer.current)
    pending.current = next
    saveTimer.current = setTimeout(flush, 800)
  }

  const add = async () => {
    const name = newName.trim()
    if (!name) return
    try {
      const c = await clientList.create(wsKey, { name, notes: '', condition: 'none', plan: { ...DEFAULT_PLAN, members: [{ kind: 'adult', name }] } })
      setClients((l) => [c, ...(l ?? [])])
      setActive(c.id)
      setNewName('')
    } catch {
      setOffline(true)
    }
  }

  const remove = async (c: ClientRecord) => {
    if (!window.confirm(tr(`Delete ${c.name} and their plan?`, `${c.name} ও তার পরিকল্পনা মুছবেন?`))) return
    if (pending.current?.id === c.id) {
      clearTimeout(saveTimer.current)
      pending.current = null
    }
    try {
      await clientList.remove(wsKey, c.id)
    } catch {
      setOffline(true)
      return
    }
    try {
      localStorage.removeItem(`${CLIENT_KEY}.${c.id}`)
    } catch {
      /* ignore */
    }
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
          <CardHeader icon={UserRound} title={tr('Clients', 'ক্লায়েন্ট')} subtitle={tr('Private: only someone with your key can open this list.', 'ব্যক্তিগত: শুধু আপনার চাবি থাকলেই এই তালিকা খোলা যায়।')} />
          {wsKey && (
            <div className="mb-3 flex flex-wrap items-center gap-2">
              <button type="button" className={btn.secondary} aria-expanded={showKey} onClick={() => setShowKey(!showKey)}>
                <KeyRound className="h-3.5 w-3.5" />
                {showKey ? tr('Hide my key', 'চাবি লুকান') : tr('Show my key', 'আমার চাবি দেখুন')}
              </button>
              <button type="button" className={btn.secondary} onClick={lock}>
                <Lock className="h-3.5 w-3.5" />
                {tr('Close on this device', 'এই ডিভাইসে বন্ধ করুন')}
              </button>
              {showKey && (
                <div className="w-full rounded-xl bg-warn-soft px-4 py-3 text-sm text-warn-ink">
                  <code className="block font-mono text-base break-all select-all">{wsKey}</code>
                  <p className="mt-1 text-xs">
                    {tr('Write this key down and keep it private. It opens your client list on another device. We cannot recover it if you lose it.', 'চাবিটি লিখে রাখুন, কাউকে দেবেন না। অন্য ডিভাইসে তালিকা খুলতে এটি লাগবে। হারালে আমরা ফেরত দিতে পারব না।')}
                  </p>
                </div>
              )}
            </div>
          )}
          {offline && (
            <p className="mb-3 text-xs text-warn-ink">
              {tr('Could not reach the client list; plans are kept on this device only.', 'ক্লায়েন্ট তালিকায় পৌঁছানো যায়নি; পরিকল্পনা শুধু এই ডিভাইসে থাকবে।')}
            </p>
          )}
          {!wsKey ? (
            <div className="space-y-4">
              <p className="text-sm text-ink-2">
                {tr('Client names and health notes are private, so your list opens with a key. Start a new list, or enter the key you already have.', 'ক্লায়েন্টের নাম ও স্বাস্থ্যের নোট গোপনীয়, তাই তালিকা চাবি দিয়ে খোলে। নতুন তালিকা শুরু করুন, অথবা আগের চাবি দিন।')}
              </p>
              <button type="button" className={btn.primary} onClick={openNew}>
                <KeyRound className="h-4 w-4" />
                {tr('Start a private client list', 'ব্যক্তিগত তালিকা শুরু করুন')}
              </button>
              <form
                className="flex flex-wrap items-center gap-2"
                onSubmit={(e) => {
                  e.preventDefault()
                  setKeyError(null)
                  rememberKey(keyInput.trim())
                }}
              >
                <input
                  type="password"
                  autoComplete="off"
                  value={keyInput}
                  onChange={(e) => setKeyInput(e.target.value)}
                  placeholder={tr('I have a key', 'আমার চাবি আছে')}
                  aria-label={tr('Your client list key', 'আপনার তালিকার চাবি')}
                  className={cx(inputCls, 'h-9 w-64 py-1')}
                />
                <button type="submit" className={btn.secondary} disabled={!keyInput.trim()}>
                  {tr('Open my list', 'আমার তালিকা খুলুন')}
                </button>
              </form>
              {keyError && <p className="text-xs text-warn-ink">{keyError}</p>}
            </div>
          ) : !clients ? (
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
