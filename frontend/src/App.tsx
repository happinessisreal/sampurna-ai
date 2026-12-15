import { useEffect, useRef, useState, type Dispatch, type SetStateAction } from 'react'
import { ArrowLeft, ArrowRight, Briefcase, House, Loader2, Moon, Stethoscope, Sun } from 'lucide-react'
import { api } from './api'
import { AgentCopilot } from './components/AgentCopilot'
import { EconomicsReport } from './components/EconomicsReport'
import { FoodDatabase } from './components/FoodDatabase'
import { FormulationLab } from './components/FormulationLab'
import { ClientsPanel } from './components/consumer/ClientsPanel'
import { FoodGuide } from './components/consumer/FoodGuide'
import { CONSUMER_KEY } from './components/consumer/household'
import { MealPlanner } from './components/consumer/MealPlanner'
import { MolecularLab } from './components/MolecularLab'
import { NumberBadge, PageHeader, btn, cx, inputCls } from './components/ui'
import { COPY } from './i18n'
import { applyTheme, initialTheme, type Theme } from './theme'
import type {
  Audience,
  EconomicsRequest,
  FormulateAgentResponse,
  HealthInfo,
  Ingredient,
  Lang,
  OptimizeRequest,
  OptimizeResponse,
  ParetoPoint,
  ParetoResponse,
  Preset,
  Section,
} from './types'

const DEFAULT_ECON: EconomicsRequest = {
  batch_size_kg: 1000,
  processing_packaging_bdt_per_kg: 18,
  wholesale_price_bdt_per_kg: 245,
  daily_servings: 10000,
  operating_days_per_year: 250,
}

const DEFAULT_REQ: OptimizeRequest = {
  mode: 'cheapest',
  standard: 'fao_2013_diaas',
  price_tier: 'open_market',
  min_score: 1.0,
  max_budget_bdt: null,
  max_mass_g: 250.0,
  protein_target_g: 20.0,
  cost_weight: 0.55,
  excluded_allergens: [],
  include_ids: [],
  exclude_ids: [],
  price_overrides: {},
  min_fibrous_share: 0.35,
  economics: DEFAULT_ECON,
}

/** Each audience has its own pages; the first one opens by default. */
const SECTIONS: Record<Audience, Section[]> = {
  home: ['plan', 'shopping', 'guide'],
  nutri: ['client', 'recipe', 'foods'],
  biz: ['canteen', 'product', 'scale', 'taste', 'ai'],
}
/** Business pages that form a numbered flow: build the recipe, then cost and report it. */
const FLOW: Section[] = ['product', 'scale']
const AUDIENCES: Array<{ id: Audience; icon: typeof House; param: string }> = [
  { id: 'home', icon: House, param: 'home' },
  { id: 'nutri', icon: Stethoscope, param: 'nutritionist' },
  { id: 'biz', icon: Briefcase, param: 'business' },
]

function initialRoute(): { audience: Audience; section: Section } {
  const q = new URLSearchParams(window.location.search)
  const audience = AUDIENCES.find((a) => a.param === q.get('view'))?.id ?? 'home'

  const sec = q.get('section') as Section | null
  return { audience, section: sec && SECTIONS[audience].includes(sec) ? sec : SECTIONS[audience][0] }
}

export function App() {
  const [lang, setLang] = useState<Lang>(() => {
    const q = new URLSearchParams(window.location.search).get('lang')
    if (q === 'en' || q === 'bn') return q
    try {
      return localStorage.getItem('sampurna.lang') === 'en' ? 'en' : 'bn'
    } catch {
      return 'bn'
    }
  })
  const [theme, setTheme] = useState<Theme>(initialTheme)
  const [route, setRoute] = useState(initialRoute)
  const lastSection = useRef<Record<Audience, Section>>({ home: 'plan', nutri: 'client', biz: 'canteen' })

  const [health, setHealth] = useState<HealthInfo | null>(null)
  const [presets, setPresets] = useState<Preset[]>([])
  const [activePresetId, setActivePresetId] = useState('')
  const [plantIngs, setPlantIngs] = useState<Ingredient[]>([])
  const [baselines, setBaselines] = useState<Ingredient[]>([])
  const [req, setReq] = useState<OptimizeRequest>(DEFAULT_REQ)
  const [econReq, setEconReq] = useState<EconomicsRequest>(DEFAULT_ECON)
  const [optResult, setOptResult] = useState<OptimizeResponse | null>(null)
  const [pareto, setPareto] = useState<ParetoResponse | null>(null)
  const [optLoading, setOptLoading] = useState(false)
  const [agentResult, setAgentResult] = useState<FormulateAgentResponse | null>(null)
  const [agentLoading, setAgentLoading] = useState(false)

  const t = COPY[lang]
  const { audience, section } = route

  // ---- Preferences & URL ----
  useEffect(() => {
    document.documentElement.lang = lang
    try {
      localStorage.setItem('sampurna.lang', lang)
    } catch {
      /* storage unavailable */
    }
  }, [lang])

  useEffect(() => {
    applyTheme(theme)
  }, [theme])

  useEffect(() => {
    lastSection.current[audience] = section
    const q = new URLSearchParams()
    if (audience !== 'home') q.set('view', AUDIENCES.find((a) => a.id === audience)!.param)
    if (section !== SECTIONS[audience][0]) q.set('section', section)
    const qs = q.toString()
    window.history.replaceState(null, '', qs ? `?${qs}` : window.location.pathname)
    window.scrollTo({ top: 0 })
  }, [audience, section])

  const toggleTheme = () => {
    const next: Theme = theme === 'dark' ? 'light' : 'dark'
    applyTheme(next) // before re-render, so charts read the new colours
    setTheme(next)
  }
  const goAudience = (a: Audience) => setRoute({ audience: a, section: lastSection.current[a] })
  const goSection = (s: Section) => setRoute({ audience, section: s })

  // ---- Data ----
  useEffect(() => {
    api.health().then(setHealth).catch(() => setHealth(null))
    api.presets().then(setPresets)
    api.ingredients().then((d) => {
      setPlantIngs(d.plant_ingredients)
      setBaselines(d.baselines)
    })
  }, [])

  const optReqId = useRef(0)
  const runOptimize = async (r: OptimizeRequest) => {
    const payload = { ...r, economics: econReq }
    const id = ++optReqId.current
    setOptLoading(true)
    try {
      const [optRes, parRes] = await Promise.all([api.optimize(payload), api.pareto(payload)])
      if (id !== optReqId.current) return // a newer calculation superseded this one
      setOptResult(optRes)
      setPareto(parRes)
    } finally {
      if (id === optReqId.current) setOptLoading(false)
    }
  }

  // Any settings change recalculates automatically after a short pause.
  useEffect(() => {
    const timer = setTimeout(() => runOptimize(req), 400)
    return () => clearTimeout(timer)
  }, [req])

  /** Edits made by hand no longer match the chosen example. */
  const editReq: Dispatch<SetStateAction<OptimizeRequest>> = (v) => {
    setActivePresetId('')
    setReq(v)
  }

  const applyPreset = (id: string) => {
    const p = presets.find((x) => x.id === id)
    if (!p) return
    setActivePresetId(id)
    setReq({ ...DEFAULT_REQ, ...p.request, price_overrides: p.request.price_overrides ?? {}, economics: econReq })
  }

  const handleSelectPareto = async (pt: ParetoPoint) => {
    setOptLoading(true)
    try {
      setOptResult(await api.scoreDirect(pt.grams_by_id, req.standard, req.price_tier, req.price_overrides, econReq))
    } finally {
      setOptLoading(false)
    }
  }

  const handleRecalcEcon = async (nextEcon: EconomicsRequest) => {
    if (!optResult?.grams_by_id) return
    setOptResult(
      await api.scoreDirect(optResult.grams_by_id, req.standard, req.price_tier, req.price_overrides, nextEcon)
    )
  }

  const handleRunAgent = async (brief: string) => {
    setAgentLoading(true)
    try {
      const res = await api.runAgents(brief, req.standard, req.price_tier, lang)
      setAgentResult(res)
      // The assistant's recipe becomes the current recipe on the other business pages.
      setOptResult(
        await api.scoreDirect(
          Object.fromEntries(res.score.items.map((i) => [i.id, i.grams])),
          req.standard,
          req.price_tier,
          req.price_overrides,
          econReq
        )
      )
    } finally {
      setAgentLoading(false)
    }
  }

  // ---- Page chrome ----
  const audienceLabel: Record<Audience, string> = { home: t.aud_home, nutri: t.aud_nutri, biz: t.aud_biz }
  const isRecipePage = section === 'recipe' || section === 'product'

  const pageRight = isRecipePage ? (
    <div className="flex flex-wrap items-center gap-3">
      <span className="flex items-center gap-1.5 text-xs text-ink-3" aria-live="polite">
        {optLoading ? (
          <Loader2 className="h-3.5 w-3.5 animate-spin" />
        ) : (
          <span className="h-1.5 w-1.5 rounded-full bg-brand-solid" />
        )}
        {optLoading ? t.auto_busy : t.auto_on}
      </span>
      {presets.length > 0 && (
        <select
          aria-label={t.example_label}
          value={activePresetId}
          onChange={(e) => applyPreset(e.target.value)}
          className={cx(inputCls, 'py-1.5 pr-8 text-xs')}
        >
          <option value="">{t.example_pick}</option>
          {presets.map((p) => (
            <option key={p.id} value={p.id}>
              {lang === 'bn' ? p.name_bn : p.name_en}
            </option>
          ))}
        </select>
      )}
    </div>
  ) : undefined

  return (
    <div className="flex min-h-screen flex-col bg-canvas text-ink">
      <header className="sticky top-0 z-30 border-b border-line bg-surface/85 backdrop-blur-md">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-x-4 gap-y-2 px-4 py-2.5 sm:px-6">
          <button type="button" onClick={() => goAudience('home')} className="flex items-center gap-2.5 text-left">
            <img src="/logo.svg" alt="" className="h-8 w-8 rounded-lg" />
            <span className="leading-tight">
              <span className="block text-[15px] font-semibold tracking-tight text-ink">{t.brand}</span>
              <span className="hidden text-xs text-ink-3 sm:block">{t.subbrand}</span>
            </span>
          </button>

          <nav
            aria-label="Audience"
            className="order-last flex w-full items-center gap-1 rounded-full border border-line bg-muted p-1 sm:order-none sm:w-auto"
          >
            {AUDIENCES.map(({ id, icon: Icon }) => [
              id === 'nutri' && <span key="divider" aria-hidden className="mx-0.5 h-5 w-px shrink-0 bg-line-strong" />,
              <button
                key={id}
                type="button"
                onClick={() => goAudience(id)}
                aria-current={audience === id ? 'page' : undefined}
                className={cx(
                  'flex flex-1 items-center justify-center gap-1.5 rounded-full py-1.5 font-medium transition sm:flex-none',
                  id === 'home' ? 'px-4 text-sm' : 'px-3 text-[13px]',
                  audience === id ? 'bg-surface text-ink shadow-sm' : 'text-ink-3 hover:text-ink'
                )}
              >
                <Icon className={id === 'home' ? 'h-4 w-4' : 'h-3.5 w-3.5'} />
                {audienceLabel[id]}
              </button>,
            ])}
          </nav>

          <div className="flex items-center gap-2">
            <div className="flex items-center rounded-full border border-line bg-muted p-1" role="group" aria-label="Language">
              {(
                [
                  ['bn', 'বাংলা'],
                  ['en', 'EN'],
                ] as const
              ).map(([code, label]) => (
                <button
                  key={code}
                  type="button"
                  onClick={() => setLang(code)}
                  aria-pressed={lang === code}
                  className={cx(
                    'rounded-full px-2.5 py-0.5 text-xs font-medium transition',
                    lang === code ? 'bg-surface text-ink shadow-sm' : 'text-ink-3 hover:text-ink'
                  )}
                >
                  {label}
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={theme === 'dark' ? t.theme_light : t.theme_dark}
              title={theme === 'dark' ? t.theme_light : t.theme_dark}
              className="flex h-8 w-8 items-center justify-center rounded-full border border-line bg-muted text-ink-2 transition hover:text-ink"
            >
              {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6 sm:py-8">
        {SECTIONS[audience].length > 1 && (
          <div role="tablist" className="mb-6 flex gap-6 overflow-x-auto border-b border-line">
            {SECTIONS[audience].map((s) => (
              <button
                key={s}
                type="button"
                role="tab"
                aria-selected={s === section}
                onClick={() => goSection(s)}
                className={cx(
                  '-mb-px border-b-2 pb-2.5 text-sm font-medium whitespace-nowrap transition',
                  s === section ? 'border-brand text-ink' : 'border-transparent text-ink-3 hover:text-ink'
                )}
              >
                <span className="flex items-center gap-2">
                  {audience === 'biz' && FLOW.includes(s) && (
                    <NumberBadge n={FLOW.indexOf(s) + 1} lang={lang} size="sm" tone={s === section ? 'solid' : 'soft'} />
                  )}
                  {t[`sec_${s}`]}
                </span>
              </button>
            ))}
          </div>
        )}
        {audience !== 'home' && <p className="-mt-3 mb-5 text-xs text-ink-3">{t.pro_note}</p>}

        <PageHeader title={t[`page_${section}_title`]} subtitle={t[`page_${section}_sub`]} right={pageRight} />

        {(section === 'plan' || section === 'shopping') && (
          <MealPlanner
            lang={lang}
            ingredients={plantIngs}
            baselines={baselines}
            view={section}
            storageKey={CONSUMER_KEY}
            onNavigate={(v) => goSection(v)}
          />
        )}
        {section === 'guide' && <FoodGuide lang={lang} ingredients={plantIngs} />}
        {section === 'client' && <ClientsPanel lang={lang} ingredients={plantIngs} baselines={baselines} />}
        {section === 'canteen' && (
          <MealPlanner
            lang={lang}
            ingredients={plantIngs}
            baselines={baselines}
            view="all"
            storageKey="sampurna.canteen.v1"
            institution
            expert
          />
        )}
        {isRecipePage && (
          <FormulationLab
            lang={lang}
            variant={section === 'recipe' ? 'nutrition' : 'business'}
            req={req}
            setReq={editReq}
            result={optResult}
            pareto={pareto}
            ingredients={plantIngs}
            onSelectParetoPoint={handleSelectPareto}
          />
        )}
        {section === 'foods' && <FoodDatabase lang={lang} plantIngredients={plantIngs} baselines={baselines} />}
        {section === 'scale' && (
          <EconomicsReport
            lang={lang}
            result={optResult}
            economicsReq={econReq}
            setEconomicsReq={setEconReq}
            onRecalculateEconomics={handleRecalcEcon}
          />
        )}
        {audience === 'biz' && FLOW.includes(section) && (
          <div className="no-print mt-8 flex justify-between">
            {section === 'scale' ? (
              <button type="button" className={btn.secondary} onClick={() => goSection('product')}>
                <ArrowLeft className="h-3.5 w-3.5" />
                {t.sec_product}
              </button>
            ) : (
              <span />
            )}
            {section === 'product' && (
              <button type="button" className={btn.primary} onClick={() => goSection('scale')} disabled={!optResult?.feasible}>
                {t.next_production}
                <ArrowRight className="h-4 w-4" />
              </button>
            )}
          </div>
        )}
        {section === 'taste' && <MolecularLab lang={lang} result={optResult} />}
        {section === 'ai' && (
          <AgentCopilot
            lang={lang}
            presets={presets}
            agentResult={agentResult}
            loading={agentLoading}
            onRunAgent={handleRunAgent}
            aiConfigured={!!health?.ai_foundry.configured}
          />
        )}
      </main>

      <footer className="border-t border-line">
        <div className="mx-auto max-w-7xl px-4 py-5 text-xs text-ink-3 sm:px-6">{t.footer_data}</div>
      </footer>
    </div>
  )
}

export default App
