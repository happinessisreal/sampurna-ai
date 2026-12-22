import { bnNum } from './i18n'
import type { Lang } from './types'

/** Number with local digit grouping (1,23,456) and Bangla digits when the UI is in Bangla. */
export function num(n: number, lang: Lang, digits = 0): string {
  return bnNum(
    n.toLocaleString('en-IN', { minimumFractionDigits: digits, maximumFractionDigits: digits }),
    lang
  )
}

/** "1 person", "4 people": the English word that fits the count. */
export const plural = (n: number, one: string, many: string) => (n === 1 ? one : many)

/** Whole-taka rows that add up exactly to the rounded total printed below them. */
export function roundToTotal(values: number[]): number[] {
  const out = values.map(Math.floor)
  let left = Math.round(values.reduce((s, v) => s + v, 0)) - out.reduce((s, v) => s + v, 0)
  const order = values.map((v, i) => [v - Math.floor(v), i]).sort((a, b) => b[0] - a[0])
  for (const [, i] of order) if (left-- > 0) out[i] += 1
  return out
}

/** Taka amount, always written the same way: ৳1,234 or ৳9.86 (no space). */
export function taka(n: number, lang: Lang, digits = 0): string {
  return n < 0 ? `−৳${num(-n, lang, digits)}` : `৳${num(n, lang, digits)}`
}
