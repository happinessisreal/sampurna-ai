import { bnNum } from './i18n'
import type { Lang } from './types'

/** Number with local digit grouping (1,23,456) and Bangla digits when the UI is in Bangla. */
export function num(n: number, lang: Lang, digits = 0): string {
  return bnNum(
    n.toLocaleString('en-IN', { minimumFractionDigits: digits, maximumFractionDigits: digits }),
    lang
  )
}

/** Taka amount, always written the same way: ৳1,234 or ৳9.86 (no space). */
export function taka(n: number, lang: Lang, digits = 0): string {
  return n < 0 ? `−৳${num(-n, lang, digits)}` : `৳${num(n, lang, digits)}`
}
