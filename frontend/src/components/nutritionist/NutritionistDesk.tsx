import { useEffect, useRef, useState } from 'react'
import { ClipboardCheck, Copy, KeyRound, Lock, MessageSquareText, Plus } from 'lucide-react'
import { clientList, community, type ClientRecord } from '../../api'
import { num } from '../../fmt'
import type { Ingredient, Lang } from '../../types'
import { Badge, Card, CardHeader, EmptyState, FieldLabel, Skeleton, btn, cx, inputCls } from '../ui'
import { CLIENT_KEY, CONDITIONS, DEFAULT_PLAN, readPlan, type Plan } from '../consumer/household'
import { ClientDesk, StatusBadge } from './ClientDesk'
import type { Chart } from './chart'

const BRAND_KEY = 'sampurna.nutritionist'
const WORKSPACE_KEY = 'sampurna.workspaceKey'
const ORDER: ClientRecord['status'][] = ['pending', 'draft', 'changes', 'approved']

const stored = (key: string) => {
  try {
    return localStorage.getItem(key) ?? ''
  } catch {
    return ''
  }
}
const planOf = (c: ClientRecord): Plan => {
  const p = readPlan(c.plan)
  return { ...p, counts: undefined, condition: c.condition === 'none' ? p.condition : c.condition }
}

/** The nutritionist's desk: charts waiting for a check, each client's chart, and the decision on it. */
export function NutritionistDesk({ lang, ingredients, baselines }: { lang: Lang; ingredients: Ingredient[]; baselines: Ingredient[] }) {
  const tr = (en: string, bn: string) => (lang === 'bn' ? bn : en)
  const [clients, setClients] = useState<ClientRecord[] | null>(null)
  const [active, setActive] = useState<string | null>(null)
  const [offline, setOffline] = useState(false)
  const [wsKey, setWsKey] = useState(() => stored(WORKSPACE_KEY))
  const [code, setCode] = useState('')
  const [copied, setCopied] = useState(false)
  const [keyInput, setKeyInput] = useState('')
  const [keyError, setKeyError] = useState<string | null>(null)
  const [showKey, setShowKey] = useState(false)
  const [newName, setNewName] = useState('')
  const [brand, setBrand] = useState<{ name: string; clinic: string }>(() => {
    try {
      return { name: '', clinic: '', ...JSON.parse(stored(BRAND_KEY) || '{}') }
    } catch {
      return { name: '', clinic: '' }
    }
  })
  const saveTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const pending = useRef<ClientRecord | null>(null)
  // Saves go out one after another, so an older one can never land after an approval.
  const queue = useRef<Promise<unknown>>(Promise.resolve())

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
    const load = (first: boolean) =>
      clientList
        .list(wsKey)
        .then((c) => {
          if (!live) return
          setOffline(false)
          // Later loads only bring in new clients, so they cannot undo what is being typed.
          setClients((old) => (first || !old ? c : [...c.filter((x) => !old.some((o) => o.id === x.id)), ...old]))
          if (first) setActive((a) => a ?? (c.find((x) => x.status === 'pending') ?? c[0])?.id ?? null)
        })
        .catch((e: Error) => {
          if (!live) return
          if (e.message.startsWith('HTTP 401')) {
            setKeyError(tr('This key does not open a client list. Check it and try again.', 'এই চাবি দিয়ে কোনো তালিকা খোলে না। দেখে আবার চেষ্টা করুন।'))
            setKeyInput(wsKey)
            rememberKey('')
          } else {
            setOffline(true)
          }
        })
    load(true)
    clientList.code(wsKey).then((r) => live && setCode(r.code)).catch(() => undefined)
    const timer = setInterval(() => document.visibilityState === 'visible' && load(false), 60_000)
    return () => {
      live = false
      clearInterval(timer)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [wsKey])

  useEffect(() => {
    try {
      localStorage.setItem(BRAND_KEY, JSON.stringify(brand))
    } catch {
      /* ignore */
    }
  }, [brand])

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

  const send = (c: ClientRecord, extra: { status?: 'approved' | 'changes'; message?: string; chart?: Chart; reviewer?: string } = {}) => {
    const job = queue.current.then(() => clientList.update(wsKey, c.id, { name: c.name, notes: c.notes, condition: c.condition, plan: c.plan, ...extra }))
    queue.current = job.catch(() => undefined)
    return job
  }
  const flush = () => {
    clearTimeout(saveTimer.current)
    const c = pending.current
    pending.current = null
    if (c) send(c).then(() => setOffline(false)).catch(() => setOffline(true))
  }
  const flushRef = useRef(flush)
  flushRef.current = flush
  // Leaving the page must not lose the last change.
  useEffect(() => () => flushRef.current(), [])

  const save = (c: ClientRecord, patch: Partial<ClientRecord>) => {
    const next = { ...c, ...patch }
    setClients((list) => list?.map((x) => (x.id === c.id ? next : x)) ?? null)
    if (pending.current && pending.current.id !== c.id) flush()
    clearTimeout(saveTimer.current)
    pending.current = next
    saveTimer.current = setTimeout(() => flushRef.current(), 800)
  }

  const decide = async (c: ClientRecord, status: 'approved' | 'changes', message: string, chart?: Chart) => {
    if (pending.current?.id === c.id) {
      clearTimeout(saveTimer.current)
      pending.current = null
    }
    try {
      const plan = planOf(c)
      const saved = await send(
        { ...c, plan: plan as unknown as Record<string, unknown>, condition: plan.condition },
        { status, message, chart, reviewer: [brand.name.trim(), brand.clinic.trim()].filter(Boolean).join(', ').slice(0, 160) }
      )
      setClients((l) => l?.map((x) => (x.id === c.id ? saved : x)) ?? null)
      setOffline(false)
      window.scrollTo({ top: 0, behavior: 'smooth' })
      return true
    } catch {
      return false
    }
  }

  const lock = () => {
    if (!window.confirm(tr('Close this client list on this device? You will need your key to open it again.', 'এই ডিভাইসে তালিকাটি বন্ধ করবেন? আবার খুলতে চাবি লাগবে।'))) return
    flush()
    try {
      // Client plans that older versions kept in this browser.
      for (const k of Object.keys(localStorage)) if (k.startsWith(CLIENT_KEY)) localStorage.removeItem(k)
    } catch {
      /* ignore */
    }
    setClients(null)
    setActive(null)
    setShowKey(false)
    setKeyInput('')
    setCode('')
    rememberKey('')
  }

  const add = async () => {
    const name = newName.trim()
    if (!name) return
    try {
      const plan = { ...DEFAULT_PLAN, members: [{ kind: 'adult' as const, name }], budget: 700 }
      const c = await clientList.create(wsKey, { name, notes: '', condition: 'none', plan })
      setClients((l) => [c, ...(l ?? [])])
      setActive(c.id)
      setNewName('')
      setOffline(false)
    } catch {
      setOffline(true)
    }
  }

  const remove = async (c: ClientRecord) => {
    if (!window.confirm(tr(`Delete ${c.name} and their chart? The client's link stops working.`, `${c.name} ও তার তালিকা মুছবেন? ক্লায়েন্টের লিংকও বন্ধ হবে।`))) return
    if (pending.current?.id === c.id) {
      clearTimeout(saveTimer.current)
      pending.current = null
    }
    try {
      await queue.current
      await clientList.remove(wsKey, c.id)
    } catch {
      setOffline(true)
      return
    }
    setClients((l) => l?.filter((x) => x.id !== c.id) ?? null)
    setActive((a) => (a === c.id ? null : a))
  }

  if (!wsKey)
    return (
      <div className="mx-auto max-w-2xl space-y-6">
        <Card>
          <CardHeader icon={KeyRound} title={tr('Open your desk', 'আপনার ডেস্ক খুলুন')} />
          <ol className="mb-5 space-y-1.5 text-sm text-ink-2">
            <li>{tr('1. Give clients your code. They send you the diet chart the app made for them.', '১. ক্লায়েন্টকে আপনার কোড দিন। অ্যাপ যে তালিকা বানিয়েছে, তারা সেটি আপনাকে পাঠাবে।')}</li>
            <li>{tr('2. See which food fills which need, and change what you want.', '২. কোন খাবারে কোন চাহিদা মেটে দেখুন, দরকারমতো বদলান।')}</li>
            <li>{tr('3. Approve it. Only then does the client get the chart with its recipes.', '৩. অনুমোদন করুন। তখনই ক্লায়েন্ট রেসিপিসহ তালিকা পাবেন।')}</li>
          </ol>
          <p className="text-sm text-ink-3">
            {tr('Client names and health notes are private, so your list opens with a key.', 'ক্লায়েন্টের নাম ও স্বাস্থ্যের নোট গোপনীয়, তাই তালিকা চাবি দিয়ে খোলে।')}
          </p>
          <button type="button" className={cx(btn.primary, 'mt-4 h-12')} onClick={openNew}>
            <KeyRound className="h-4 w-4" />
            {tr('Start a private client list', 'ব্যক্তিগত তালিকা শুরু করুন')}
          </button>
          <form
            className="mt-5 flex flex-wrap items-center gap-2 border-t border-line pt-5"
            onSubmit={(e) => {
              e.preventDefault()
              setKeyError(null)
              rememberKey(keyInput.trim())
            }}
          >
            <input type="password" autoComplete="off" value={keyInput} onChange={(e) => setKeyInput(e.target.value)} placeholder={tr('I have a key', 'আমার চাবি আছে')} aria-label={tr('Your client list key', 'আপনার তালিকার চাবি')} className={cx(inputCls, 'h-10 min-w-0 flex-1 py-1')} />
            <button type="submit" className={cx(btn.secondary, 'h-10')} disabled={!keyInput.trim()}>
              {tr('Open my list', 'আমার তালিকা খুলুন')}
            </button>
          </form>
          {keyError && <p className="mt-2 text-sm text-warn-ink">{keyError}</p>}
        </Card>
      </div>
    )

  const current = clients?.find((c) => c.id === active) ?? null
  const waiting = clients?.filter((c) => c.status === 'pending').length ?? 0

  return (
    <div className="grid items-start gap-6 lg:grid-cols-12">
      <div className="no-print space-y-6 lg:col-span-4 xl:col-span-3">
        <Card>
          <CardHeader
            icon={ClipboardCheck}
            title={tr('Clients', 'ক্লায়েন্ট')}
            subtitle={waiting ? tr(`${waiting} waiting for your check`, `${num(waiting, lang)}টি আপনার যাচাইয়ের অপেক্ষায়`) : tr('Nothing is waiting', 'কিছু অপেক্ষায় নেই')}
          />
          {offline && <p className="mb-3 rounded-lg bg-warn-soft px-3 py-2 text-xs text-warn-ink">{tr('Could not reach the server. Your last change may not be saved.', 'সার্ভারে পৌঁছানো যায়নি। শেষ পরিবর্তনটি সংরক্ষণ না-ও হতে পারে।')}</p>}
          {!clients ? (
            <Skeleton className="h-20" />
          ) : (
            <ul className="max-h-96 space-y-1.5 overflow-y-auto">
              {[...clients]
                .sort((a, b) => ORDER.indexOf(a.status) - ORDER.indexOf(b.status))
                .map((c) => (
                  <li key={c.id}>
                    <button
                      type="button"
                      onClick={() => {
                        flush()
                        setActive(c.id)
                      }}
                      aria-current={c.id === active || undefined}
                      className={cx('flex w-full flex-wrap items-center justify-between gap-1.5 rounded-xl border px-3 py-2.5 text-left text-sm transition', c.id === active ? 'border-brand bg-brand-soft font-semibold text-ink' : 'border-line hover:border-brand')}
                    >
                      <span className="min-w-0 truncate">{c.name}</span>
                      <span className="flex flex-wrap gap-1">
                        {c.condition !== 'none' && (
                          <Badge tone="danger" size="sm">
                            {tr(CONDITIONS.find((x) => x.id === c.condition)!.en, CONDITIONS.find((x) => x.id === c.condition)!.bn)}
                          </Badge>
                        )}
                        <StatusBadge lang={lang} status={c.status} />
                      </span>
                    </button>
                  </li>
                ))}
            </ul>
          )}
          <form
            className="mt-3 flex items-center gap-2"
            onSubmit={(e) => {
              e.preventDefault()
              add()
            }}
          >
            <input value={newName} maxLength={80} onChange={(e) => setNewName(e.target.value)} placeholder={tr('New client name', 'নতুন ক্লায়েন্টের নাম')} aria-label={tr('New client name', 'নতুন ক্লায়েন্টের নাম')} className={cx(inputCls, 'h-10 min-w-0 flex-1 py-1')} />
            <button type="submit" className={cx(btn.secondary, 'h-10')} disabled={!newName.trim()}>
              <Plus className="h-3.5 w-3.5" />
              {tr('Add', 'যোগ')}
            </button>
          </form>
        </Card>

        <Card>
          <FieldLabel>{tr('Your code for clients', 'ক্লায়েন্টদের জন্য আপনার কোড')}</FieldLabel>
          <div className="flex items-center gap-2">
            <code className="flex-1 rounded-xl bg-brand-soft px-3 py-2 text-center font-mono text-xl font-bold tracking-widest text-brand select-all">{code || '······'}</code>
            <button type="button" disabled={!code} className={cx(btn.secondary, 'h-11')} onClick={() => navigator.clipboard?.writeText(code).then(() => setCopied(true)).catch(() => undefined)}>
              <Copy className="h-3.5 w-3.5" />
              {copied ? tr('Copied', 'কপি হয়েছে') : tr('Copy', 'কপি')}
            </button>
          </div>
          <p className="mt-2 text-xs text-ink-3">{tr('With it they send their chart from “Weekly menu”. It cannot open your list.', '“সাপ্তাহিক মেনু” থেকে এই কোডে তারা তালিকা পাঠাবেন। এটি দিয়ে আপনার তালিকা খোলা যায় না।')}</p>
          <div className="mt-4 space-y-2 border-t border-line pt-4">
            <FieldLabel>{tr('Shown on approved charts', 'অনুমোদিত তালিকায় দেখাবে')}</FieldLabel>
            <input value={brand.name} maxLength={80} onChange={(e) => setBrand({ ...brand, name: e.target.value })} placeholder={tr('Your name', 'আপনার নাম')} aria-label={tr('Your name', 'আপনার নাম')} className={cx(inputCls, 'w-full')} />
            <input value={brand.clinic} maxLength={80} onChange={(e) => setBrand({ ...brand, clinic: e.target.value })} placeholder={tr('Clinic or organisation', 'ক্লিনিক বা প্রতিষ্ঠান')} aria-label={tr('Clinic or organisation', 'ক্লিনিক বা প্রতিষ্ঠান')} className={cx(inputCls, 'w-full')} />
          </div>
          <div className="mt-4 flex flex-wrap gap-2 border-t border-line pt-4">
            <button type="button" className={btn.secondary} aria-expanded={showKey} onClick={() => setShowKey(!showKey)}>
              <KeyRound className="h-3.5 w-3.5" />
              {showKey ? tr('Hide my key', 'চাবি লুকান') : tr('Show my key', 'আমার চাবি দেখুন')}
            </button>
            <button type="button" className={btn.secondary} onClick={lock}>
              <Lock className="h-3.5 w-3.5" />
              {tr('Close on this device', 'এই ডিভাইসে বন্ধ করুন')}
            </button>
          </div>
          {showKey && (
            <div className="mt-3 rounded-xl bg-warn-soft px-4 py-3 text-sm text-warn-ink">
              <code className="block font-mono text-base break-all select-all">{wsKey}</code>
              <p className="mt-1 text-xs">{tr('Write this key down and keep it private. It opens your client list on another device. We cannot recover it if you lose it.', 'চাবিটি লিখে রাখুন, কাউকে দেবেন না। অন্য ডিভাইসে তালিকা খুলতে এটি লাগবে। হারালে আমরা ফেরত দিতে পারব না।')}</p>
            </div>
          )}
        </Card>
        <PilotFeedback lang={lang} />
      </div>

      <div className="min-w-0 lg:col-span-8 xl:col-span-9">
        {current ? (
          <ClientDesk
            key={current.id}
            lang={lang}
            client={current}
            plan={planOf(current)}
            ingredients={ingredients}
            baselines={baselines}
            onNotes={(notes) => save(current, { notes })}
            onPlan={(patch) => {
              const plan = { ...planOf(current), ...patch }
              // The server withdraws an approved chart when it changes; show that at once.
              save(current, { plan: plan as unknown as Record<string, unknown>, condition: plan.condition, status: current.status === 'approved' ? 'pending' : current.status })
            }}
            onDecide={(status, message, chart) => decide(current, status, message, chart)}
            onDelete={() => remove(current)}
          />
        ) : (
          clients && (
            <EmptyState icon={ClipboardCheck}>
              {clients.length
                ? tr('Choose a client.', 'একজন ক্লায়েন্ট বেছে নিন।')
                : tr('Give your code to a client, or add one by name to make a chart yourself.', 'ক্লায়েন্টকে আপনার কোড দিন, অথবা নাম যোগ করে নিজেই তালিকা বানান।')}
            </EmptyState>
          )
        )}
      </div>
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
