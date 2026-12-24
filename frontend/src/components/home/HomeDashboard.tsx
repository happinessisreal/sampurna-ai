import { useEffect, useState } from 'react'
import {
  ArrowRight,
  Building2,
  CalendarDays,
  ChartColumn,
  FlaskConical,
  HandHeart,
  MessageCircleQuestion,
  Pencil,
  ShoppingBasket,
  Soup,
  Sparkles,
  Stethoscope,
  Wheat,
} from 'lucide-react'
import { api } from '../../api'
import { num, taka } from '../../fmt'
import type { Audience, Combo, Lang, Section } from '../../types'
import { CONSUMER_KEY, householdNeed, loadAdvisor, loadPlan, periodBn, periodEn } from '../consumer/household'
import { Badge, Card, NumberBadge, Skeleton, cx } from '../ui'
import { bandLabel } from './FoodCombos'

type Tile = { id: Section; icon: typeof Sparkles; en: string; bn: string }

/** Big, labelled shortcuts — one per task, like the service grid of a mobile banking app. */
const SERVICES: Tile[] = [
  { id: 'advisor', icon: Sparkles, en: 'Protein Advisor', bn: 'প্রোটিন পরামর্শ' },
  { id: 'plan', icon: CalendarDays, en: 'Weekly menu', bn: 'সাপ্তাহিক মেনু' },
  { id: 'shopping', icon: ShoppingBasket, en: 'Shopping list', bn: 'বাজারের তালিকা' },
  { id: 'track', icon: ChartColumn, en: 'My nutrition', bn: 'আমার পুষ্টি' },
  { id: 'combos', icon: Soup, en: 'Food combos', bn: 'সাশ্রয়ী জোড়া' },
  { id: 'guide', icon: Wheat, en: 'Know your food', bn: 'খাবার চিনুন' },
  { id: 'ask', icon: MessageCircleQuestion, en: 'Ask a question', bn: 'প্রশ্ন করুন' },
  { id: 'pilot', icon: HandHeart, en: 'Join the pilot', bn: 'পাইলটে যোগ দিন' },
]

export function HomeDashboard({
  lang,
  onNavigate,
  onPro,
}: {
  lang: Lang
  onNavigate: (s: Section) => void
  onPro: (a: Audience, s: Section) => void
}) {
  const tr = (en: string, bn: string) => (lang === 'bn' ? bn : en)
  const n0 = (v: number) => num(v, lang)
  const [advisor] = useState(loadAdvisor)
  const [plan] = useState(() => loadPlan(CONSUMER_KEY))
  const [best, setBest] = useState<Combo | null | undefined>(undefined)

  useEffect(() => {
    api
      .combos(plan.priceTier, plan.avoidAllergens)
      .then((d) => setBest(d.combos.find((c) => c.quality.band !== 'low') ?? null))
      .catch(() => setBest(null))
  }, [plan.priceTier, plan.avoidAllergens])

  const people = plan.members.length

  return (
    <div className="space-y-8">
      {/* Summary card */}
      <section className="relative overflow-hidden rounded-3xl bg-brand-solid p-6 text-on-brand sm:p-8">
        <div aria-hidden className="pointer-events-none absolute -top-16 -right-16 h-56 w-56 rounded-full bg-white/10" />
        <div aria-hidden className="pointer-events-none absolute -bottom-20 right-24 h-40 w-40 rounded-full bg-white/5" />
        <div className="relative max-w-2xl">
          <h1 className="text-2xl leading-snug font-bold sm:text-3xl">
            {tr('Complete, affordable nutrition for every family', 'প্রতিটি পরিবারের জন্য কম খরচে সম্পূর্ণ পুষ্টি')}
          </h1>
          <p className="mt-2 text-sm opacity-90 sm:text-base">
            {tr(
              'Find out how much protein your family needs, the cheapest local foods that give it, and what to buy — in plain words.',
              'পরিবারের কতটা প্রোটিন লাগে, কোন দেশি খাবারে সবচেয়ে কম খরচে তা মেলে, আর কী কিনবেন — সহজ ভাষায় জেনে নিন।'
            )}
          </p>
          {advisor.done ? (
            <div className="mt-5 rounded-2xl bg-white/12 p-4 ring-1 ring-white/20">
              <div className="text-xs font-medium opacity-80">
                {advisor.who === 'self' ? tr('Your plan', 'আপনার পরিকল্পনা') : tr("Your family's plan", 'আপনার পরিবারের পরিকল্পনা')}
              </div>
              <div className="mt-1 flex flex-wrap items-baseline gap-x-5 gap-y-1">
                <span className="text-2xl font-bold tabular-nums">
                  {n0(householdNeed(plan.members))} {tr('g', 'গ্রাম')}
                  <span className="ml-1 text-sm font-medium opacity-80">{tr('protein / day', 'প্রোটিন / দিন')}</span>
                </span>
                <span className="text-sm opacity-90">
                  {advisor.who === 'self' ? tr('1 person', '১ জন') : tr(`${people} ${people === 1 ? 'person' : 'people'}`, `${n0(people)} জন`)} ·{' '}
                  {tr(`${taka(plan.budget, lang)} ${periodEn(plan.days)}`, `${periodBn(plan.days)} ${taka(plan.budget, lang)}`)}
                </span>
              </div>
              <div className="mt-4 flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => onNavigate('plan')}
                  className="inline-flex h-11 items-center gap-2 rounded-xl bg-surface px-4 text-sm font-semibold text-brand shadow-sm hover:opacity-90"
                >
                  <CalendarDays className="h-4 w-4" />
                  {tr('Open my weekly menu', 'আমার সাপ্তাহিক মেনু')}
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('advisor')}
                  className="inline-flex h-11 items-center gap-2 rounded-xl px-3 text-sm font-semibold ring-1 ring-white/40 hover:bg-white/10"
                >
                  <Pencil className="h-4 w-4" />
                  {tr('See advice', 'পরামর্শ দেখুন')}
                </button>
              </div>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => onNavigate('advisor')}
              className="mt-5 inline-flex h-14 items-center gap-2 rounded-2xl bg-surface px-6 text-base font-semibold text-brand shadow-sm hover:opacity-90"
            >
              {tr('Start — 4 quick questions', 'শুরু করুন — ৪টি ছোট প্রশ্ন')}
              <ArrowRight className="h-5 w-5" />
            </button>
          )}
        </div>
      </section>

      {/* Service grid */}
      <section aria-label={tr('Services', 'সেবাসমূহ')}>
        <div className="grid grid-cols-4 gap-x-2 gap-y-5 rounded-3xl border border-line bg-surface p-4 sm:gap-6 sm:p-6 lg:grid-cols-8">
          {SERVICES.map((s) => (
            <button
              key={s.id}
              type="button"
              onClick={() => onNavigate(s.id)}
              className="group flex flex-col items-center gap-2 rounded-xl p-1 text-center"
            >
              <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-brand-soft text-brand transition group-hover:bg-brand-solid group-hover:text-on-brand sm:h-16 sm:w-16">
                <s.icon className="h-6 w-6 sm:h-7 sm:w-7" />
              </span>
              <span className="text-xs leading-tight font-medium text-ink sm:text-sm">{tr(s.en, s.bn)}</span>
            </button>
          ))}
        </div>
      </section>

      {/* Best value today */}
      <section>
        <h2 className="mb-3 text-lg font-semibold text-ink">{tr("Today's best value", 'আজকের সেরা সাশ্রয়ী পদ')}</h2>
        {best === undefined ? (
          <Skeleton className="h-32" />
        ) : best ? (
          <button type="button" onClick={() => onNavigate('combos')} className="block w-full text-left">
            <Card className="transition hover:border-brand">
              <div className="flex items-center gap-4">
                <span className="text-4xl leading-none" aria-hidden>
                  {best.emoji}
                </span>
                <div className="min-w-0 flex-1">
                  <div className="text-lg font-semibold text-ink">{tr(best.dish_en, best.dish_bn)}</div>
                  <div className="mt-1 flex flex-wrap items-center gap-2 text-sm text-ink-2">
                    <Badge tone={best.quality.band === 'excellent' ? 'brand' : 'teal'}>{bandLabel(best.quality.band, lang)}</Badge>
                    {best.saving_vs_chicken_pct != null && best.saving_vs_chicken_pct > 0 && (
                      <span>
                        {tr(`${best.saving_vs_chicken_pct}% cheaper than chicken`, `মুরগির চেয়ে ${n0(best.saving_vs_chicken_pct)}% কম খরচ`)}
                      </span>
                    )}
                  </div>
                </div>
                <div className="shrink-0 text-right">
                  <div className="text-2xl font-bold text-brand tabular-nums">{taka(best.label.cost_bdt, lang, 2)}</div>
                  <div className="text-xs text-ink-3">{tr('20 g protein', '২০ গ্রাম প্রোটিন')}</div>
                </div>
                <ArrowRight className="hidden h-5 w-5 shrink-0 text-ink-3 sm:block" />
              </div>
            </Card>
          </button>
        ) : null}
      </section>

      {/* How it works */}
      <section>
        <h2 className="mb-3 text-lg font-semibold text-ink">{tr('How it works', 'কীভাবে কাজ করে')}</h2>
        <ol className="grid gap-3 sm:grid-cols-3">
          {[
            [tr('Answer 4 questions', '৪টি প্রশ্নের উত্তর দিন'), tr('Who eats, your budget, what to avoid.', 'কারা খাবেন, বাজেট, কী বাদ দেবেন।')],
            [tr('Get your menu', 'মেনু পেয়ে যান'), tr('The cheapest complete-protein dishes for each day.', 'প্রতিদিনের সবচেয়ে সাশ্রয়ী সম্পূর্ণ-প্রোটিন পদ।')],
            [tr('Go shopping', 'বাজারে যান'), tr('A list with amounts and costs — print it or read it aloud.', 'পরিমাণ ও দামসহ তালিকা — প্রিন্ট করুন বা শুনুন।')],
          ].map(([t, s], i) => (
            <li key={i} className="flex gap-3 rounded-2xl border border-line bg-surface p-4">
              <NumberBadge n={i + 1} lang={lang} />
              <div>
                <div className="font-semibold text-ink">{t}</div>
                <div className="mt-0.5 text-sm text-ink-3">{s}</div>
              </div>
            </li>
          ))}
        </ol>
      </section>

      {/* Professionals: same engine */}
      <section id="professionals" className="scroll-mt-24">
        <h2 className="text-lg font-semibold text-ink">{tr('For professionals', 'পেশাদারদের জন্য')}</h2>
        <p className="mt-1 mb-3 text-sm text-ink-3">
          {tr(
            'The same nutrition engine, with the detail professionals need.',
            'একই পুষ্টি-হিসাবের ইঞ্জিন — পেশাদারদের প্রয়োজনীয় বিস্তারিতসহ।'
          )}
        </p>
        <div className="grid gap-3 md:grid-cols-3">
          {(
            [
              ['nutri', 'client', Stethoscope, tr('Nutritionists', 'পুষ্টিবিদ'), tr('Check the diet chart the app made for a client, change it and approve it.', 'ক্লায়েন্টের জন্য অ্যাপের বানানো খাদ্যতালিকা যাচাই, বদল ও অনুমোদন করুন।')],
              ['canteen', 'canteen', Building2, tr('Canteens & schools', 'ক্যান্টিন ও স্কুল'), tr('Menus for hundreds of people, purchase orders and impact figures.', 'শত শত মানুষের মেনু, ক্রয় আদেশ ও প্রভাবের হিসাব।')],
              ['maker', 'product', FlaskConical, tr('Food makers', 'খাদ্য প্রস্তুতকারক'), tr('Design affordable plant-protein products: recipe, cost, taste and scale-up.', 'সাশ্রয়ী উদ্ভিজ্জ-প্রোটিন পণ্য তৈরি: রেসিপি, খরচ, স্বাদ ও উৎপাদন।')],
            ] as const
          ).map(([aud, sec, Icon, title, sub]) => (
            <button
              key={sec}
              type="button"
              onClick={() => onPro(aud, sec)}
              className={cx('flex items-start gap-3 rounded-2xl border border-line bg-surface p-4 text-left transition hover:border-brand')}
            >
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-muted text-ink-2">
                <Icon className="h-5 w-5" />
              </span>
              <span className="min-w-0">
                <span className="block font-semibold text-ink">{title}</span>
                <span className="mt-0.5 block text-sm text-ink-3">{sub}</span>
              </span>
            </button>
          ))}
        </div>
      </section>
    </div>
  )
}
