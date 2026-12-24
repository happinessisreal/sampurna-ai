import { useEffect, useRef, useState, type Dispatch, type SetStateAction } from 'react'
import {
  ArrowLeft,
  ArrowRight,
  Briefcase,
  Building2,
  CalendarDays,
  ChartColumn,
  ExternalLink,
  FlaskConical,
  House,
  Loader2,
  Moon,
  Pencil,
  ShoppingBasket,
  Sparkles,
  Stethoscope,
  Sun,
} from 'lucide-react'
import { api } from './api'
import { AgentCopilot } from './components/AgentCopilot'
import { EconomicsReport } from './components/EconomicsReport'
import { FoodDatabase } from './components/FoodDatabase'
import { FormulationLab } from './components/FormulationLab'
import { FoodGuide } from './components/consumer/FoodGuide'
import { CONSUMER_KEY } from './components/consumer/household'
import { MealPlanner } from './components/consumer/MealPlanner'
import { NutritionistDesk } from './components/nutritionist/NutritionistDesk'
import { ReviewPage } from './components/nutritionist/ReviewPage'
import { currentReview } from './components/nutritionist/reviewLink'
import { MolecularLab } from './components/MolecularLab'
import { AdvisorWizard } from './components/home/AdvisorWizard'
import { AskAdvisor } from './components/home/AskAdvisor'
import { NutritionTracker } from './components/track/NutritionTracker'
import { FoodCombos } from './components/home/FoodCombos'
import { HomeDashboard } from './components/home/HomeDashboard'
import { HowWeCalculate } from './components/home/HowWeCalculate'
import { PilotProgram } from './components/home/PilotProgram'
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

const REPO_URL = 'https://github.com/happinessisreal/sampurna-ai'

/** Each audience has its own pages; the first one opens by default. */
const SECTIONS: Record<Audience, Section[]> = {
  home: ['home', 'advisor', 'plan', 'shopping', 'track', 'combos', 'guide', 'ask', 'trust', 'pilot', 'review'],
  nutri: ['client'],
  canteen: ['canteen'],
  maker: ['product', 'scale', 'taste', 'foods', 'ai'],
}
/** Pages listed in the tab row (the rest open from the home screen and footer). */
const TABS: Record<Audience, Section[]> = {
  home: ['home', 'advisor', 'plan', 'shopping', 'track', 'combos', 'guide', 'ask'],
  nutri: SECTIONS.nutri,
  canteen: SECTIONS.canteen,
  maker: SECTIONS.maker,
}
/** Phone bottom bar for the family app, like a mobile banking app. */
const BOTTOM_NAV: Array<{ id: Section; icon: typeof House }> = [
  { id: 'home', icon: House },
  { id: 'advisor', icon: Sparkles },
  { id: 'plan', icon: CalendarDays },
  { id: 'shopping', icon: ShoppingBasket },
  { id: 'track', icon: ChartColumn },
]
/** Pages that draw their own heading. */
const OWN_HEADER: Section[] = ['home', 'advisor']
/** Food-maker pages that form a numbered flow: build the recipe, then cost and report it. */
const FLOW: Section[] = ['product', 'scale']
const AUDIENCES: Array<{ id: Audience; icon: typeof House; param: string }> = [
  { id: 'home', icon: House, param: 'home' },
  { id: 'nutri', icon: Stethoscope, param: 'nutritionist' },
  { id: 'canteen', icon: Building2, param: 'canteen' },
  { id: 'maker', icon: FlaskConical, param: 'maker' },
]

function initialRoute(): { audience: Audience; section: Section } {
  const q = new URLSearchParams(window.location.search)
  // Older links had canteens and food makers in one "business" area.
  const view = q.get('view') === 'business' ? (SECTIONS.maker.includes(q.get('section') as Section) ? 'maker' : 'canteen') : q.get('view')
  const audience = AUDIENCES.find((a) => a.param === view)?.id ?? 'home'
  // A shared plan link (?plan=ID) opens the weekly menu, which loads it.
  if (audience === 'home' && q.get('plan')) return { audience, section: 'plan' }
  // A nutritionist's answer (?review=TOKEN).
  if (audience === 'home' && q.get('review')) return { audience, section: 'review' }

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
  const firstRoute = useRef(true)
  const toPros = useRef(false)
  const lastSection = useRef<Record<Audience, Section>>({ home: 'home', nutri: 'client', canteen: 'canteen', maker: 'product' })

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
    if (section === 'review' && currentReview()) q.set('review', currentReview())
    else if (section !== SECTIONS[audience][0]) q.set('section', section)
    const plan = new URLSearchParams(window.location.search).get('plan')
    if (plan) q.set('plan', plan) // kept until the planner has loaded it
    const qs = q.toString()
    const url = qs ? `?${qs}` : ''
    // One history entry per page, so the phone's Back button moves inside the app.
    if (url !== window.location.search)
      window.history[firstRoute.current ? 'replaceState' : 'pushState'](null, '', url || window.location.pathname)
    firstRoute.current = false
    window.scrollTo({ top: 0 })
    if (toPros.current) document.getElementById('professionals')?.scrollIntoView()
    toPros.current = false
  }, [audience, section])

  useEffect(() => {
    const onBack = () => setRoute(initialRoute())
    window.addEventListener('popstate', onBack)
    return () => window.removeEventListener('popstate', onBack)
  }, [])

  const toggleTheme = () => {
    const next: Theme = theme === 'dark' ? 'light' : 'dark'
    applyTheme(next) // before re-render, so charts read the new colours
    setTheme(next)
  }
  const goSection = (s: Section) => setRoute({ audience, section: s })
  const goHome = (s: Section) => setRoute({ audience: 'home', section: s })
  /** The home page's list of professional areas. */
  const goPros = () => {
    toPros.current = true
    if (audience === 'home' && section === 'home') document.getElementById('professionals')?.scrollIntoView({ behavior: 'smooth' })
    else goHome('home')
  }
  const goPro = (a: Audience, s: Section) => setRoute({ audience: a, section: s })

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
  const audienceLabel: Record<Audience, string> = { home: t.aud_home, nutri: t.aud_nutri, canteen: t.aud_canteen, maker: t.aud_maker }
  const isRecipePage = section === 'product'

  const pageRight =
    section === 'plan' ? (
      <button type="button" className={btn.secondary} onClick={() => goSection('advisor')}>
        <Pencil className="h-3.5 w-3.5" />
        {t.edit_answers}
      </button>
    ) : isRecipePage ? (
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

  const isHome = audience === 'home'
  const langToggle = (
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
            'rounded-full px-2.5 py-1 text-xs font-medium transition',
            lang === code ? 'bg-surface text-ink shadow-sm' : 'text-ink-3 hover:text-ink'
          )}
        >
          {label}
        </button>
      ))}
    </div>
  )
  const area = AUDIENCES.find((a) => a.id === audience)!

  return (
    <div className="flex min-h-screen flex-col bg-canvas text-ink">
      <header className="sticky top-0 z-30 border-b border-line bg-surface/85 backdrop-blur-md">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-x-4 gap-y-2 px-4 py-2.5 sm:px-6">
          <button type="button" onClick={() => goHome('home')} className="flex items-center gap-2.5 text-left">
            <img src="/logo.svg" alt="" className="h-9 w-9 rounded-lg" />
            <span className="leading-tight">
              <span className="block text-base font-bold tracking-tight text-ink">{t.brand}</span>
              <span className="hidden text-xs text-ink-3 sm:block">{t.subbrand}</span>
            </span>
          </button>

          {!isHome && (
            <span className="order-last flex w-full items-center gap-1.5 text-sm font-semibold text-ink sm:order-none sm:w-auto">
              <area.icon className="h-4 w-4 text-brand" />
              {audienceLabel[audience]}
              <button type="button" onClick={goPros} className={cx(btn.link, 'ml-2 text-xs font-medium')}>
                {t.pro_other}
              </button>
            </span>
          )}

          <div className="flex items-center gap-2">
            {isHome ? (
              <button
                type="button"
                onClick={goPros}
                className="flex h-8 items-center gap-1.5 rounded-full border border-line bg-muted px-3 text-xs font-medium text-ink-2 transition hover:text-ink"
              >
                <Briefcase className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">{t.pro_entry}</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => goHome(lastSection.current.home)}
                className="flex h-8 items-center gap-1.5 rounded-full bg-brand-solid px-3 text-xs font-semibold text-on-brand transition hover:bg-brand-solid-hover"
              >
                <House className="h-3.5 w-3.5" />
                {t.back_home}
              </button>
            )}
            {langToggle}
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

      <main className={cx('mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6 sm:py-8', isHome && 'pb-28 lg:pb-8')}>
        {TABS[audience].length > 1 && (
          <div role="tablist" className={cx('mb-6 gap-6 overflow-x-auto overflow-y-hidden border-b border-line', isHome ? 'hidden lg:flex' : 'flex')}>
            {TABS[audience].map((s) => (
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
                  {audience === 'maker' && FLOW.includes(s) && (
                    <NumberBadge n={FLOW.indexOf(s) + 1} lang={lang} size="sm" tone={s === section ? 'solid' : 'soft'} />
                  )}
                  {t[`sec_${s}`]}
                </span>
              </button>
            ))}
          </div>
        )}
        {!OWN_HEADER.includes(section) && (
          <PageHeader title={t[`page_${section}_title`]} subtitle={t[`page_${section}_sub`]} right={pageRight} />
        )}

        {section === 'home' && <HomeDashboard lang={lang} onNavigate={goHome} onPro={goPro} />}
        {section === 'advisor' && (
          <AdvisorWizard lang={lang} ingredients={plantIngs} baselines={baselines} onNavigate={goHome} />
        )}
        {section === 'track' && <NutritionTracker lang={lang} onNavigate={goHome} />}
        {section === 'combos' && <FoodCombos lang={lang} onNavigate={goHome} />}
        {section === 'ask' && <AskAdvisor lang={lang} onNavigate={goHome} />}
        {section === 'trust' && (
          <HowWeCalculate lang={lang} ingredients={plantIngs} baselines={baselines} onNavigate={goHome} />
        )}
        {section === 'pilot' && <PilotProgram lang={lang} />}
        {(section === 'plan' || section === 'shopping') && (
          <MealPlanner
            lang={lang}
            ingredients={plantIngs}
            baselines={baselines}
            view={section}
            storageKey={CONSUMER_KEY}
            onNavigate={(v) => goSection(v)}
            aboveNav
          />
        )}
        {section === 'guide' && <FoodGuide lang={lang} ingredients={plantIngs} />}
        {section === 'client' && <NutritionistDesk lang={lang} ingredients={plantIngs} baselines={baselines} />}
        {section === 'review' && <ReviewPage key={currentReview()} lang={lang} />}
        {section === 'canteen' && (
          <MealPlanner
            lang={lang}
            ingredients={plantIngs}
            baselines={baselines}
            view="all"
            storageKey="sampurna.canteen.v1"
            institution
          />
        )}
        {isRecipePage && (
          <FormulationLab
            lang={lang}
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
        {audience === 'maker' && FLOW.includes(section) && (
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

      <footer className={cx('border-t border-line', isHome && 'pb-20 lg:pb-0')}>
        <div className="mx-auto flex max-w-7xl flex-col gap-2 px-4 py-5 text-xs text-ink-3 sm:px-6">
          <p className="font-medium text-ink-2">{t.tagline}</p>
          <p>{t.footer_data}</p>
          <p className="flex flex-wrap gap-x-4 gap-y-1">
            <button type="button" className="hover:text-brand" onClick={() => goHome('trust')}>
              {t.footer_trust}
            </button>
            <button type="button" className="hover:text-brand" onClick={() => goHome('pilot')}>
              {t.footer_pilot}
            </button>
            <a className="inline-flex items-center gap-1 hover:text-brand" href={REPO_URL} target="_blank" rel="noreferrer">
              {t.footer_code}
              <ExternalLink className="h-3 w-3" />
            </a>
          </p>
        </div>
      </footer>

      {isHome && (
        <nav
          aria-label={t.nav_home}
          className="no-print fixed inset-x-0 bottom-0 z-30 border-t border-line bg-surface/95 pb-[env(safe-area-inset-bottom)] backdrop-blur lg:hidden"
        >
          <div className="mx-auto grid h-16 max-w-lg grid-cols-5">
            {BOTTOM_NAV.map(({ id, icon: Icon }) => {
              const on = section === id
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => goSection(id)}
                  aria-current={on ? 'page' : undefined}
                  className={cx('flex flex-col items-center justify-center gap-1 text-[11px] font-medium transition', on ? 'text-brand' : 'text-ink-3')}
                >
                  <span className={cx('flex h-7 w-12 items-center justify-center rounded-full transition', on && 'bg-brand-soft')}>
                    <Icon className="h-5 w-5" />
                  </span>
                  {t[`nav_${id}`]}
                </button>
              )
            })}
          </div>
        </nav>
      )}
    </div>
  )
}

export default App
