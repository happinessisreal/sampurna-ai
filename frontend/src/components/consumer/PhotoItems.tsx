import { X } from 'lucide-react'
import { num } from '../../fmt'
import type { Lang } from '../../types'
import { itemById } from '../track/nutrition'

/** Foods added to the shopping list from a photo report: a serving for each person. We have no shop price for most of them. */
export function ItemTable({ lang, ids, people, onRemove }: { lang: Lang; ids: string[]; people: number; onRemove: (id: string) => void }) {
  const tr = (en: string, bn: string) => (lang === 'bn' ? bn : en)
  const items = ids.map((id) => itemById.get(id)).filter((i) => i !== undefined)
  return (
    <div className="mt-4 rounded-xl border border-line bg-canvas p-3">
      <div className="text-sm font-semibold text-ink">{tr('Also buy, from your photo report', 'ছবির রিপোর্ট থেকে আরও যা কিনবেন')}</div>
      <ul className="mt-2 divide-y divide-line">
        {items.map((i) => (
          <li key={i.id} className="flex items-center gap-2 py-1.5 text-sm text-ink">
            <span aria-hidden>{i.emoji}</span>
            <span className="flex-1">{tr(i.en, i.bn)}</span>
            <span className="text-ink-2 tabular-nums">{tr(`about ${i.grams * people} g`, `প্রায় ${num(i.grams * people, lang)} গ্রাম`)}</span>
            <button type="button" className="no-print p-1 text-ink-3 hover:text-danger" aria-label={tr(`Remove ${i.en}`, `${i.bn} বাদ দিন`)} onClick={() => onRemove(i.id)}>
              <X className="h-4 w-4" />
            </button>
          </li>
        ))}
      </ul>
      <p className="mt-1 text-xs text-ink-3">{tr('One serving each. Not in the total above: ask the price at the shop.', 'জনপ্রতি এক পরিবেশন। উপরের মোটে ধরা নেই: দাম দোকানে জেনে নিন।')}</p>
    </div>
  )
}
