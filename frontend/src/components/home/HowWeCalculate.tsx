import { useEffect, useState, type ReactNode } from 'react'
import { BookOpen, Calculator, ChevronDown, ExternalLink, Scale, ShieldCheck, Sparkles, Store, Wheat } from 'lucide-react'
import { community, type PriceMeta } from '../../api'
import { num, taka } from '../../fmt'
import { foodName } from '../../foods'
import type { Ingredient, Lang, Section } from '../../types'
import { DEFAULT_NEED, KINDS, PER_KG, PLAN_SHARE } from '../consumer/household'
import { Badge, Card, NumberBadge, btn, cx, table } from '../ui'

const REPO = 'https://github.com/happinessisreal/sampurna-ai'

const SOURCES: Array<{ label: string; url: string }> = [
  { label: 'WHO/FAO/UNU (2007) Protein and amino acid requirements, TRS 935', url: 'https://iris.who.int/handle/10665/43411' },
  { label: 'FAO (2013) Dietary protein quality evaluation in human nutrition, FNP 92', url: 'https://www.fao.org/ag/humannutrition/35978-02317b979a686a57aa4593304ffc17f06.pdf' },
  { label: 'FAO/WHO (2001) Human vitamin and mineral requirements', url: 'https://www.fao.org/4/y2809e/y2809e00.htm' },
  { label: 'FAO/WHO/UNU (2004) Human energy requirements', url: 'https://www.fao.org/4/y5686e/y5686e00.htm' },
  { label: 'USDA FoodData Central', url: 'https://fdc.nal.usda.gov/' },
  { label: 'TCB daily market prices (Dhaka)', url: 'https://tcb.gov.bd/' },
  { label: 'Poore & Nemecek (2018) Science 360:987 — food climate footprints', url: 'https://doi.org/10.1126/science.aaq0216' },
]

/**
 * "How we calculate": every number in the app, where it comes from, what is
 * verified and what is an estimate, what AI does and does not do, and the limits.
 */
export function HowWeCalculate({
  lang,
  ingredients,
  baselines,
  onNavigate,
}: {
  lang: Lang
  ingredients: Ingredient[]
  baselines: Ingredient[]
  onNavigate: (s: Section) => void
}) {
  const tr = (en: string, bn: string) => (lang === 'bn' ? bn : en)
  const n0 = (v: number, d = 0) => num(v, lang, d)
  const [meta, setMeta] = useState<PriceMeta | null>(null)
  const [showFoods, setShowFoods] = useState(false)
  useEffect(() => {
    community.priceMeta().then(setMeta).catch(() => undefined)
  }, [])
  const foods = [...ingredients, ...baselines]
  const verified = foods.filter((f) => f.verified).length

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <Card tone="brand">
        <div className="flex items-start gap-3">
          <ShieldCheck className="mt-0.5 h-6 w-6 shrink-0 text-brand" />
          <div className="text-sm text-ink-2">
            <p className="font-semibold text-ink">
              {tr('Every number comes from a calculator, not from AI guesses.', 'প্রতিটি সংখ্যা আসে হিসাব-যন্ত্র থেকে, AI-এর অনুমান থেকে নয়।')}
            </p>
            <p className="mt-1">
              {tr(
                `The same inputs always give the same answer. ${n0(verified)} of ${n0(foods.length)} foods use checked data; the rest are marked “estimate” wherever they appear. All code and data are open.`,
                `একই তথ্য দিলে সবসময় একই উত্তর আসে। ${n0(foods.length)}টি খাবারের ${n0(verified)}টির তথ্য যাচাইকৃত; বাকিগুলো যেখানেই দেখানো হয় সেখানে “আনুমানিক” লেখা থাকে। সব কোড ও ডেটা উন্মুক্ত।`
              )}
            </p>
          </div>
        </div>
      </Card>

      <Step n={1} icon={Scale} lang={lang} title={tr('How much protein each person needs', 'প্রত্যেকের কতটা প্রোটিন লাগে')}>
        <p>
          {tr(
            'We use the safe protein intakes set by WHO, FAO and UNU (2007). If you give a weight, we multiply it by the grams per kg below; otherwise we use a typical figure for the group.',
            'আমরা WHO, FAO ও UNU (২০০৭)-এর নির্ধারিত নিরাপদ প্রোটিন মাত্রা ব্যবহার করি। ওজন দিলে নিচের "কেজিপ্রতি গ্রাম" দিয়ে গুণ করি; না দিলে দলের সাধারণ মান ধরি।'
          )}
        </p>
        <div className={cx(table.wrap, 'mt-3')}>
          <table className={table.table}>
            <thead>
              <tr className={table.headRow}>
                <th className={table.th}>{tr('Group', 'দল')}</th>
                <th className={cx(table.th, 'text-right')}>{tr('Typical need / day', 'সাধারণ চাহিদা / দিন')}</th>
                <th className={cx(table.th, 'text-right')}>{tr('Per kg of weight', 'ওজনের কেজিপ্রতি')}</th>
              </tr>
            </thead>
            <tbody className={table.body}>
              {KINDS.map((k) => (
                <tr key={k.kind}>
                  <td className={table.td}>
                    {tr(k.en, k.bn)} <span className="text-ink-3">({tr(k.note_en, k.note_bn)})</span>
                  </td>
                  <td className={cx(table.td, 'text-right tabular-nums')}>
                    {n0(DEFAULT_NEED[k.kind])} {tr('g', 'গ্রাম')}
                  </td>
                  <td className={cx(table.td, 'text-right tabular-nums')}>
                    {n0(PER_KG[k.kind], 2)} {tr('g', 'গ্রাম')}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="mt-3">
          {tr(
            `The weekly plan aims to give about ${Math.round(PLAN_SHARE * 100)}% of this from the planned protein dishes; rice, vegetables, fruit and milk give the rest.`,
            `সাপ্তাহিক পরিকল্পনা এর প্রায় ${n0(Math.round(PLAN_SHARE * 100))}% দেয় পরিকল্পিত প্রোটিন পদ থেকে; বাকিটা ভাত, সবজি, ফল ও দুধ থেকে।`
          )}
        </p>
      </Step>

      <Step n={2} icon={Wheat} lang={lang} title={tr('What is in each food', 'কোন খাবারে কী আছে')}>
        <p>
          {tr(
            'Protein, energy, iron, zinc, fibre and the 9 protein building blocks (essential amino acids) for each food come from USDA FoodData Central and published food tables. Each food lists its exact source below.',
            'প্রতিটি খাবারের প্রোটিন, শক্তি, আয়রন, জিংক, আঁশ আর প্রোটিনের ৯টি গাঁথুনি-উপাদান (অত্যাবশ্যকীয় অ্যামিনো অ্যাসিড) নেওয়া হয়েছে USDA FoodData Central ও প্রকাশিত খাদ্য-তালিকা থেকে। নিচে প্রতিটি খাবারের সঠিক উৎস দেওয়া আছে।'
          )}
        </p>
      </Step>

      <Step n={3} icon={BookOpen} lang={lang} title={tr('Protein quality: why mixing foods matters', 'প্রোটিনের মান: কেন খাবার মেশানো দরকার')}>
        <p>
          {tr(
            'The body needs all 9 building blocks together. Dal is short of one, rice of another — so each alone scores low, but together they cover each other. We score this with the FAO (2013) DIAAS method: 100% or more is "excellent" (complete protein), 75–99% is "good".',
            'শরীরের ৯টি গাঁথুনি-উপাদানই একসাথে দরকার। ডালে একটি কম, চালে আরেকটি — তাই একা খেলে মান কম, কিন্তু একসাথে খেলে একে অপরকে পূরণ করে। আমরা এটি মাপি FAO (২০১৩) DIAAS পদ্ধতিতে: ১০০% বা বেশি "চমৎকার" (সম্পূর্ণ প্রোটিন), ৭৫–৯৯% "ভালো"।'
          )}{' '}
          <button type="button" className={btn.link} onClick={() => onNavigate('combos')}>
            {tr('See it for local dishes', 'দেশি পদে দেখুন')}
          </button>
        </p>
      </Step>

      <Step n={4} icon={Store} lang={lang} title={tr('Prices', 'দাম')}>
        <p>
          {tr(
            'Shop prices come from Dhaka retail markets and the government TCB daily price list. TCB prices are the cheaper subsidised prices from TCB trucks and family cards.',
            'দোকানের দাম নেওয়া হয় ঢাকার খুচরা বাজার ও সরকারি TCB-র দৈনিক দামের তালিকা থেকে। TCB দাম মানে TCB ট্রাক ও ফ্যামিলি কার্ডের ভর্তুকি দেওয়া কম দাম।'
          )}{' '}
          {meta?.updated &&
            tr(
              `Last checked: ${new Date(meta.updated).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })}.`,
              `সর্বশেষ যাচাই: ${new Date(meta.updated).toLocaleDateString('bn-BD', { day: 'numeric', month: 'long', year: 'numeric' })}।`
            )}{' '}
          {tr(
            'Prices differ by area and season, so you can type the price at your own shop in the shopping list — every total updates — and share it to help others.',
            'এলাকা ও মৌসুম অনুযায়ী দাম বদলায়, তাই বাজারের তালিকায় নিজের দোকানের দাম লিখতে পারেন — সব হিসাব বদলে যায় — আর অন্যদের সাহায্যে তা শেয়ার করতে পারেন।'
          )}
        </p>
      </Step>

      <Step n={5} icon={Calculator} lang={lang} title={tr('Finding the cheapest healthy mix', 'সবচেয়ে সস্তা স্বাস্থ্যকর মিশ্রণ খোঁজা')}>
        <p>
          {tr(
            'A mathematical method called linear programming checks every possible mix of the foods you can eat and picks the cheapest one that still gives complete protein — while respecting allergies, your budget and how much of each food tastes right.',
            '"লিনিয়ার প্রোগ্রামিং" নামের একটি গাণিতিক পদ্ধতি আপনার খাওয়া যায় এমন খাবারের সব সম্ভাব্য মিশ্রণ যাচাই করে সবচেয়ে সস্তাটি বেছে নেয়, যাতে প্রোটিন সম্পূর্ণ থাকে — অ্যালার্জি, বাজেট আর স্বাদের সীমা মেনে।'
          )}
        </p>
      </Step>

      <Step n={6} icon={Sparkles} lang={lang} title={tr('What AI does — and does not do', 'AI কী করে — আর কী করে না')}>
        <ul className="list-disc space-y-1 pl-5">
          <li>{tr('AI reads your question in Bangla or English and explains the answer in plain words.', 'AI আপনার বাংলা বা ইংরেজি প্রশ্ন বোঝে এবং সহজ ভাষায় উত্তর বুঝিয়ে বলে।')}</li>
          <li>{tr('To answer, it must call the same calculator — it cannot invent prices, grams or scores.', 'উত্তর দিতে তাকে একই হিসাব-যন্ত্র ব্যবহার করতে হয় — সে দাম, গ্রাম বা স্কোর বানাতে পারে না।')}</li>
          <li>{tr('If AI is unavailable, you still get the calculator’s answer.', 'AI চালু না থাকলেও হিসাব-যন্ত্রের উত্তর পাবেন।')}</li>
        </ul>
      </Step>

      <Card>
        <h3 className="font-semibold text-ink">{tr('Limits — please read', 'সীমাবদ্ধতা — দয়া করে পড়ুন')}</h3>
        <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-ink-2">
          <li>{tr('This is general guidance, not medical advice. For illness, pregnancy or a child who is not growing well, see a doctor or nutritionist.', 'এটি সাধারণ নির্দেশনা, চিকিৎসা পরামর্শ নয়। অসুস্থতা, গর্ভাবস্থা বা শিশুর বৃদ্ধি ঠিকমতো না হলে চিকিৎসক বা পুষ্টিবিদের পরামর্শ নিন।')}</li>
          <li>{tr('Weights are for dry, raw food. Cooking changes the weight, not the protein.', 'ওজনগুলো শুকনো, কাঁচা খাবারের। রান্নায় ওজন বদলায়, প্রোটিন নয়।')}</li>
          <li>{tr('Foods marked “estimate” use less certain data; we show them so you can judge.', '“আনুমানিক” চিহ্নিত খাবারের তথ্য কম নিশ্চিত; আপনি যেন বিচার করতে পারেন তাই দেখানো হয়।')}</li>
          <li>{tr('Taste and cooking advice are suggestions that families and nutritionists are testing with us in our pilot.', 'স্বাদ ও রান্নার পরামর্শগুলো প্রস্তাব — পাইলটে পরিবার ও পুষ্টিবিদরা আমাদের সাথে এগুলো যাচাই করছেন।')}</li>
        </ul>
        <div className="mt-4 flex flex-wrap gap-3">
          <button type="button" className={btn.primary} onClick={() => onNavigate('pilot')}>
            {tr('Help us check the science — join the pilot', 'বিজ্ঞান যাচাইয়ে সাহায্য করুন — পাইলটে যোগ দিন')}
          </button>
          <a className={btn.secondary} href={REPO} target="_blank" rel="noreferrer">
            <ExternalLink className="h-3.5 w-3.5" />
            {tr('Open code & data', 'উন্মুক্ত কোড ও ডেটা')}
          </a>
        </div>
      </Card>

      <Card>
        <button
          type="button"
          aria-expanded={showFoods}
          onClick={() => setShowFoods(!showFoods)}
          className="flex w-full items-center justify-between gap-2 text-left font-semibold text-ink"
        >
          {tr(`Every food and its source (${foods.length})`, `প্রতিটি খাবার ও তার উৎস (${n0(foods.length)})`)}
          <ChevronDown className={cx('h-4 w-4 text-ink-3 transition', showFoods && 'rotate-180')} />
        </button>
        {showFoods && (
          <div className={cx(table.wrap, 'mt-4')}>
            <table className={table.table}>
              <thead>
                <tr className={table.headRow}>
                  <th className={table.th}>{tr('Food', 'খাবার')}</th>
                  <th className={cx(table.th, 'text-right')}>{tr('Protein /100 g', 'প্রোটিন /১০০ গ্রা')}</th>
                  <th className={cx(table.th, 'text-right')}>{tr('Shop / TCB per kg', 'দোকান / TCB কেজি')}</th>
                  <th className={table.th}>{tr('Nutrition source', 'পুষ্টির উৎস')}</th>
                  <th className={table.th}>{tr('Price source', 'দামের উৎস')}</th>
                </tr>
              </thead>
              <tbody className={table.body}>
                {foods.map((f) => (
                  <tr key={f.id}>
                    <td className={table.td}>
                      <div className="font-medium text-ink">{foodName(f.id, lang, f.name)}</div>
                      {f.verified ? (
                        <Badge size="sm">{tr('Verified', 'যাচাইকৃত')}</Badge>
                      ) : (
                        <Badge size="sm" tone="warn">
                          {tr('Estimate', 'আনুমানিক')}
                        </Badge>
                      )}
                    </td>
                    <td className={cx(table.td, 'text-right tabular-nums')}>
                      {n0(f.protein_g_per_100g, 1)} {tr('g', 'গ্রা')}
                    </td>
                    <td className={cx(table.td, 'text-right whitespace-nowrap tabular-nums')}>
                      {taka(f.price_bdt_per_kg_open, lang)} / {taka(f.price_bdt_per_kg_tcb, lang)}
                    </td>
                    <td className={cx(table.td, 'text-ink-3')}>{f.source_nutrition}</td>
                    <td className={cx(table.td, 'text-ink-3')}>{f.source_price}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <Card>
        <h3 className="font-semibold text-ink">{tr('My nutrition: how the tracker estimates', 'আমার পুষ্টি: কীভাবে আনুমানিক হিসাব করি')}</h3>
        <ul className="mt-2 list-disc space-y-1.5 pl-5 text-sm leading-relaxed text-ink-2">
          <li>{tr('Daily needs come from FAO/WHO tables by age, sex, activity, pregnancy and breastfeeding. Energy also uses weight when you give it. Fibre follows WHO (2023).', 'দৈনিক চাহিদা আসে FAO/WHO-র সারণি থেকে: বয়স, লিঙ্গ, পরিশ্রম, গর্ভাবস্থা ও বুকের দুধ খাওয়ানো অনুযায়ী। ওজন দিলে শক্তির হিসাবে সেটিও ধরা হয়। আঁশের লক্ষ্য WHO (২০২৩) অনুযায়ী।')}</li>
          <li>{tr('Food values are USDA figures for cooked food. Some local foods use the closest match: carp for rui, shad for hilsa, catfish for pangas.', 'খাবারের পুষ্টিমান USDA-র, বেশির ভাগ রান্না করা অবস্থায়। কিছু দেশি খাবারে কাছাকাছি খাবারের মান ধরা হয়েছে: রুইয়ের জন্য কার্প, ইলিশের জন্য শ্যাড, পাঙ্গাসের জন্য ক্যাটফিশ।')}</li>
          <li>{tr('Serving sizes and home recipes are our own typical estimates; your plate may differ. Small fish such as mola are not in the list yet.', 'পরিবেশনের মাপ ও রান্নার উপকরণ আমাদের নিজস্ব সাধারণ অনুমান; আপনার প্লেট আলাদা হতে পারে। মলার মতো ছোট মাছ এখনো তালিকায় নেই।')}</li>
          <li>{tr('A bar turns amber below 70% of the need. For healthy people one low day is not a problem; look at the week.', 'চাহিদার ৭০%-এর কম হলে দাগ হলুদ হয়। সুস্থ মানুষের এক দিন কম হলে সমস্যা নেই; পুরো সপ্তাহ দেখুন।')}</li>
          <li>{tr('The log stays on your phone and is never sent to us. A nutritionist has not reviewed this tool yet.', 'খাবারের হিসাব আপনার ফোনেই থাকে, আমাদের কাছে আসে না। কোনো পুষ্টিবিদ এখনো এটি যাচাই করেননি।')}</li>
        </ul>
      </Card>

      <Card>
        <h3 className="font-semibold text-ink">{tr('Main references', 'প্রধান তথ্যসূত্র')}</h3>
        <ul className="mt-2 space-y-1.5 text-sm">
          {SOURCES.map((s) => (
            <li key={s.url}>
              <a href={s.url} target="_blank" rel="noreferrer" className="inline-flex items-start gap-1.5 text-brand hover:underline">
                <ExternalLink className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                {s.label}
              </a>
            </li>
          ))}
        </ul>
      </Card>
    </div>
  )
}

function Step({
  n,
  icon: Icon,
  title,
  lang,
  children,
}: {
  n: number
  icon: typeof Scale
  title: string
  lang: Lang
  children: ReactNode
}) {
  return (
    <Card>
      <div className="flex items-start gap-3">
        <NumberBadge n={n} lang={lang} />
        <div className="min-w-0 flex-1">
          <h3 className="flex items-center gap-2 font-semibold text-ink">
            <Icon className="h-[18px] w-[18px] text-brand" aria-hidden />
            {title}
          </h3>
          <div className="mt-2 text-sm leading-relaxed text-ink-2">{children}</div>
        </div>
      </div>
    </Card>
  )
}
