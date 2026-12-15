import { useState } from 'react'
import { HelpCircle } from 'lucide-react'
import { GLOSSARY } from '../foods'
import type { Lang } from '../types'

/** A small "?" that explains a term in plain language on hover, focus or tap. */
export function Hint({ term, text, lang }: { term?: keyof typeof GLOSSARY | string; text?: string; lang: Lang }) {
  const [open, setOpen] = useState(false)
  const body = text ?? (term && GLOSSARY[term] ? GLOSSARY[term][lang] : '')
  if (!body) return null
  return (
    <span className="relative ml-1 inline-flex align-middle">
      <button
        type="button"
        aria-label={lang === 'bn' ? 'ব্যাখ্যা' : 'What does this mean?'}
        aria-expanded={open}
        onClick={(e) => {
          e.stopPropagation()
          setOpen((o) => !o)
        }}
        onMouseEnter={() => setOpen(true)}
        onMouseLeave={() => setOpen(false)}
        onFocus={() => setOpen(true)}
        onBlur={() => setOpen(false)}
        className="inline-flex rounded-full text-ink-3 transition hover:text-brand"
      >
        <HelpCircle className="h-3.5 w-3.5" />
      </button>
      {open && (
        <span
          role="tooltip"
          className="absolute top-6 left-1/2 z-50 w-64 -translate-x-1/2 rounded-xl border border-line bg-surface p-3 text-left text-xs leading-relaxed font-normal text-ink-2 shadow-lg"
        >
          {body}
        </span>
      )}
    </span>
  )
}
