import { useEffect, useState } from 'react'
import { BookOpen, Database, ExternalLink, Search } from 'lucide-react'
import { api } from '../api'
import { num, taka } from '../fmt'
import { FOOD_INFO, foodName } from '../foods'
import { COPY } from '../i18n'
import { Hint } from './Hint'
import { Badge, Card, CardHeader, btn, cx, inputCls, table } from './ui'
import type { Ingredient, Lang, RagHit } from '../types'

interface Props {
  lang: Lang
  plantIngredients: Ingredient[]
  baselines: Ingredient[]
}

export function FoodDatabase({ lang, plantIngredients, baselines }: Props) {
  const t = COPY[lang]
  const tr = (en: string, bn: string) => (lang === 'bn' ? bn : en)
  const [filter, setFilter] = useState('')
  const [query, setQuery] = useState('lentil rice protein quality DIAAS')
  const [hits, setHits] = useState<RagHit[]>([])
  const [paperCount, setPaperCount] = useState(0)

  const search = (q = query) => api.papers(q).then((d) => setHits(d.hits ?? []))

  useEffect(() => {
    api.papers().then((d) => setPaperCount(d.papers?.length ?? 0))
    search()
  }, [])

  const rows = [...plantIngredients, ...baselines].filter((ing) => {
    const q = filter.trim().toLowerCase()
    if (!q) return true
    return (
      ing.name.toLowerCase().includes(q) ||
      ing.name_bn.includes(filter.trim()) ||
      foodName(ing.id, 'en', '').toLowerCase().includes(q) ||
      ing.category.toLowerCase().includes(q)
    )
  })

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader
          icon={Database}
          title={tr('Foods', 'খাবার')}
          subtitle={tr(
            `${rows.length} foods · values per 100 g of dry food`,
            `${num(rows.length, lang)}টি খাবার · প্রতি ১০০ গ্রাম শুকনো খাবারের মান`
          )}
          right={
            <input
              type="search"
              value={filter}
              onChange={(e) => setFilter(e.target.value)}
              placeholder={tr('Search foods…', 'খাবার খুঁজুন…')}
              aria-label={tr('Search foods', 'খাবার খুঁজুন')}
              className={cx(inputCls, 'w-56 py-1.5 text-xs')}
            />
          }
        />
        <div className={table.wrap}>
          <table className={table.table}>
            <thead>
              <tr className={table.headRow}>
                <th className={table.th}>{tr('Food', 'খাবার')}</th>
                <th className={cx(table.th, 'text-right')}>{tr('Protein', 'প্রোটিন')}</th>
                <th className={cx(table.th, 'text-right')}>
                  <span className="inline-flex items-center">
                    {tr('Digestibility', 'হজমযোগ্যতা')}
                    <Hint
                      lang={lang}
                      text={tr(
                        'Share of the protein the body actually absorbs (true ileal digestibility, used for the DIAAS score).',
                        'প্রোটিনের যে অংশ শরীর আসলে শোষণ করে (DIAAS স্কোরে ব্যবহৃত ইলিয়াল হজমযোগ্যতা)।'
                      )}
                    />
                  </span>
                </th>
                <th className={cx(table.th, 'text-right')}>{tr('Iron', 'আয়রন')}</th>
                <th className={cx(table.th, 'text-right')}>{tr('Zinc', 'জিংক')}</th>
                <th className={cx(table.th, 'text-right')}>{tr('Fibre', 'আঁশ')}</th>
                <th className={cx(table.th, 'text-right')}>{tr('Price / kg', 'দাম / কেজি')}</th>
                <th className={cx(table.th, 'text-right')}>
                  <span className="inline-flex items-center">
                    {tr('Climate', 'জলবায়ু')}
                    <Hint lang={lang} term="co2" />
                  </span>
                </th>
                <th className={cx(table.th, 'text-right')}>{t.col_status}</th>
              </tr>
            </thead>
            <tbody className={table.body}>
              {rows.map((ing) => (
                <tr key={ing.id}>
                  <td className={table.td}>
                    <div className="flex items-start gap-2.5">
                      <span className="text-base leading-5" aria-hidden>
                        {FOOD_INFO[ing.id]?.emoji}
                      </span>
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2 text-sm font-medium text-ink">
                          {foodName(ing.id, lang, lang === 'bn' ? ing.name_bn : ing.name)}
                          {ing.is_baseline && (
                            <Badge tone="neutral" size="sm">
                              {tr('Comparison', 'তুলনার জন্য')}
                            </Badge>
                          )}
                        </div>
                        <div className="max-w-xs truncate text-xs text-ink-3" title={ing.source_nutrition}>
                          {ing.source_nutrition}
                        </div>
                      </div>
                    </div>
                  </td>
                  <td className={cx(table.td, 'text-right tabular-nums')}>{num(ing.protein_g_per_100g, lang, 1)} g</td>
                  <td className={cx(table.td, 'text-right tabular-nums')}>{num(ing.diaas_ileal_factor * 100, lang)}%</td>
                  <td className={cx(table.td, 'text-right tabular-nums')}>{num(ing.iron_mg_per_100g, lang, 1)} mg</td>
                  <td className={cx(table.td, 'text-right tabular-nums')}>{num(ing.zinc_mg_per_100g, lang, 1)} mg</td>
                  <td className={cx(table.td, 'text-right tabular-nums')}>{num(ing.fiber_g_per_100g, lang, 1)} g</td>
                  <td className={cx(table.td, 'text-right whitespace-nowrap tabular-nums')} title={ing.source_price}>
                    {taka(ing.price_bdt_per_kg_open, lang)}
                    {ing.price_bdt_per_kg_tcb !== ing.price_bdt_per_kg_open && (
                      <span className="text-ink-3"> · TCB {taka(ing.price_bdt_per_kg_tcb, lang)}</span>
                    )}
                  </td>
                  <td className={cx(table.td, 'text-right whitespace-nowrap tabular-nums')} title={ing.source_co2e}>
                    {num(ing.co2e_kg_per_kg, lang, 2)} kg
                  </td>
                  <td className={cx(table.td, 'text-right')}>
                    <Badge tone={ing.verified ? 'brand' : 'warn'}>{ing.verified ? t.verified_ok : t.proxy_warn}</Badge>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="mt-3 text-xs text-ink-3">
          {tr(
            'Climate = kg of CO₂-equivalent emitted per kg of food. Hover a price or climate value to see its source.',
            'জলবায়ু = প্রতি কেজি খাবারে নির্গত CO₂-সমতুল্য কেজি। উৎস দেখতে দাম বা জলবায়ুর মানের উপর মাউস রাখুন।'
          )}
        </p>
      </Card>

      <Card>
        <CardHeader
          icon={BookOpen}
          title={t.rag_title}
          subtitle={tr(
            `${paperCount} open-access, peer-reviewed studies`,
            `${num(paperCount, lang)}টি উন্মুক্ত, পিয়ার-রিভিউড গবেষণা`
          )}
        />
        <form
          className="mb-5 flex gap-2"
          onSubmit={(e) => {
            e.preventDefault()
            search()
          }}
        >
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            aria-label={tr('Search the papers', 'গবেষণাপত্রে খুঁজুন')}
            className={cx(inputCls, 'flex-1')}
          />
          <button type="submit" className={btn.primary}>
            <Search className="h-4 w-4" />
            {tr('Search', 'খুঁজুন')}
          </button>
        </form>
        <ul className="divide-y divide-line">
          {hits.map((hit) => (
            <li key={`${hit.filename}-${hit.section}`} className="py-4 first:pt-0 last:pb-0">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="text-sm font-medium text-ink">{hit.title}</div>
                <Badge tone="neutral">
                  {tr('Match', 'মিল')} {num(hit.score * 100, lang)}%
                </Badge>
              </div>
              <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-ink-3">
                <span>{hit.citation}</span>
                {hit.doi && (
                  <a
                    href={`https://doi.org/${hit.doi}`}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 text-brand hover:underline"
                  >
                    DOI {hit.doi}
                    <ExternalLink className="h-3 w-3" />
                  </a>
                )}
              </div>
              <p className="mt-2 text-sm leading-relaxed text-ink-2">{hit.excerpt}</p>
            </li>
          ))}
        </ul>
      </Card>
    </div>
  )
}
