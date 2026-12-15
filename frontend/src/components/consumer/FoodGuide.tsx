import { useEffect, useState } from 'react'
import { Search } from 'lucide-react'
import { community, type PriceMeta } from '../../api'
import { num, taka } from '../../fmt'
import { FOOD_INFO, foodName } from '../../foods'
import type { Ingredient, Lang } from '../../types'
import { Badge, Card, Skeleton, cx, inputCls } from '../ui'

/** Plain-language guide to every food the planner can use. No lab numbers. */
export function FoodGuide({ lang, ingredients }: { lang: Lang; ingredients: Ingredient[] }) {
  const tr = (en: string, bn: string) => (lang === 'bn' ? bn : en)
  const [q, setQ] = useState('')
  const [meta, setMeta] = useState<PriceMeta | null>(null)
  const [crowd, setCrowd] = useState<Record<string, { median: number; reports: number }>>({})
  useEffect(() => {
    community.priceMeta().then(setMeta).catch(() => undefined)
    community.priceReports().then((r) => setCrowd(r.foods)).catch(() => undefined)
  }, [])
  const rows = ingredients
    .filter((i) => FOOD_INFO[i.id])
    .filter((i) => {
      const s = q.trim().toLowerCase()
      return !s || `${foodName(i.id, lang, i.name)} ${i.name} ${i.name_bn}`.toLowerCase().includes(s)
    })
    .sort((a, b) => a.price_bdt_per_kg_open / a.protein_g_per_100g - b.price_bdt_per_kg_open / b.protein_g_per_100g)

  return (
    <div className="space-y-5">
      <div className="relative max-w-sm">
        <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-ink-3" />
        <input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder={tr('Search foods…', 'খাবার খুঁজুন…')}
          aria-label={tr('Search foods', 'খাবার খুঁজুন')}
          className={cx(inputCls, 'h-11 w-full pl-9')}
        />
      </div>
      <p className={cx('text-xs', meta?.stale ? 'text-warn-ink' : 'text-ink-3')}>
        {tr('Best value for protein first.', 'প্রোটিনের হিসাবে সবচেয়ে সাশ্রয়ী আগে।')}{' '}
        {meta?.updated &&
          tr(
            `Prices checked ${new Date(meta.updated).toLocaleDateString('en-GB', { month: 'short', year: 'numeric' })}${meta.stale ? ' — may be out of date' : ''}.`,
            `দাম যাচাই ${new Date(meta.updated).toLocaleDateString('bn-BD', { month: 'long', year: 'numeric' })}${meta.stale ? ' — পুরোনো হতে পারে' : ''}।`
          )}
      </p>
      {!ingredients.length ? (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {[0, 1, 2].map((i) => (
            <Skeleton key={i} className="h-40" />
          ))}
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {rows.map((i) => {
            const f = FOOD_INFO[i.id]
            const tcb = i.price_bdt_per_kg_tcb < i.price_bdt_per_kg_open
            return (
              <Card key={i.id} className="flex flex-col">
                <div className="flex items-start gap-3">
                  <span className="text-2xl leading-none" aria-hidden>
                    {f.emoji}
                  </span>
                  <div className="min-w-0 flex-1">
                    <h3 className="font-semibold text-ink">{foodName(i.id, lang, i.name)}</h3>
                    <div className="mt-0.5 text-sm text-ink-2 tabular-nums">
                      {taka(i.price_bdt_per_kg_open, lang)}
                      {tr('/kg', '/কেজি')}
                      {tcb && (
                        <span className="text-ink-3">
                          {' '}
                          · TCB {taka(i.price_bdt_per_kg_tcb, lang)}
                        </span>
                      )}
                    </div>
                    {crowd[i.id] && (
                        <div className="text-xs text-ink-3">
                          {tr(
                            `People paid ~${taka(crowd[i.id].median, lang)} (${num(crowd[i.id].reports, lang)} reports)`,
                            `মানুষ দিয়েছেন ~${taka(crowd[i.id].median, lang)} (${num(crowd[i.id].reports, lang)}টি তথ্য)`
                          )}
                        </div>
                      )}
                  </div>
                  {!i.verified && <Badge tone="warn">{tr('Price estimate', 'আনুমানিক দাম')}</Badge>}
                </div>
                <p className="mt-3 text-sm text-ink-2">{tr(f.what_en, f.what_bn)}</p>
                <p className="mt-2 text-sm text-ink-3">{tr(f.why_en, f.why_bn)}</p>
                {f.prep_en && (
                  <p className="mt-auto pt-3 text-xs text-ink-3">
                    <span className="font-medium text-ink-2">{tr('Cooking tip: ', 'রান্নার টিপস: ')}</span>
                    {tr(f.prep_en, f.prep_bn!)}
                  </p>
                )}
              </Card>
            )
          })}
        </div>
      )}
    </div>
  )
}
