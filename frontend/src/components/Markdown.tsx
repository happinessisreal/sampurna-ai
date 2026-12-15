/**
 * Renders the small Markdown subset the backend report uses — headings, quotes,
 * bullet and numbered lists, tables, **bold**, *italic*, `values` and links —
 * as styled React elements (no raw HTML is ever injected).
 */
import type { ReactNode } from 'react'
import { Badge, cx, table } from './ui'

type Align = 'left' | 'right' | 'center'
type Block =
  | { kind: 'h'; level: number; text: string }
  | { kind: 'quote'; lines: string[] }
  | { kind: 'list'; ordered: boolean; items: Array<{ text: string; sub: string[] }> }
  | { kind: 'table'; head: string[]; align: Align[]; rows: string[][] }
  | { kind: 'hr' }
  | { kind: 'p'; text: string }

const RE_HEADING = /^(#{1,6})\s+(.*)$/
const RE_HR = /^\s*(-{3,}|\*{3,}|_{3,})\s*$/
const RE_ITEM = /^(\s*)([-*]|\d+\.)\s+(.*)$/
const RE_TABLE_SEP = /^\s*\|?\s*:?-{3,}:?\s*(\|\s*:?-{3,}:?\s*)*\|?\s*$/

const cells = (line: string) =>
  line
    .trim()
    .replace(/^\|/, '')
    .replace(/\|$/, '')
    .split('|')
    .map((c) => c.trim())

function parse(src: string): Block[] {
  const lines = src.replace(/\r\n?/g, '\n').split('\n')
  const out: Block[] = []
  let i = 0
  const startsBlock = (l: string, next?: string) =>
    !l.trim() ||
    RE_HEADING.test(l) ||
    RE_HR.test(l) ||
    l.startsWith('>') ||
    RE_ITEM.test(l) ||
    (l.trim().startsWith('|') && next !== undefined && RE_TABLE_SEP.test(next))

  while (i < lines.length) {
    const line = lines[i]
    if (!line.trim()) {
      i++
      continue
    }
    const h = RE_HEADING.exec(line)
    if (h) {
      out.push({ kind: 'h', level: h[1].length, text: h[2].trim() })
      i++
      continue
    }
    if (RE_HR.test(line)) {
      out.push({ kind: 'hr' })
      i++
      continue
    }
    if (line.startsWith('>')) {
      const q: string[] = []
      while (i < lines.length && lines[i].startsWith('>')) q.push(lines[i++].replace(/^>\s?/, '').trim())
      out.push({ kind: 'quote', lines: q.filter(Boolean) })
      continue
    }
    if (line.trim().startsWith('|') && i + 1 < lines.length && RE_TABLE_SEP.test(lines[i + 1])) {
      const head = cells(line)
      const align: Align[] = cells(lines[i + 1]).map((c) =>
        c.startsWith(':') && c.endsWith(':') ? 'center' : c.endsWith(':') ? 'right' : 'left'
      )
      i += 2
      const rows: string[][] = []
      while (i < lines.length && lines[i].trim().startsWith('|')) rows.push(cells(lines[i++]))
      out.push({ kind: 'table', head, align, rows })
      continue
    }
    const item = RE_ITEM.exec(line)
    if (item) {
      const ordered = /\d/.test(item[2])
      const items: Array<{ text: string; sub: string[] }> = []
      while (i < lines.length) {
        const m = RE_ITEM.exec(lines[i])
        if (!m) break
        if (m[1].length >= 2 && items.length) items[items.length - 1].sub.push(m[3])
        else if (/\d/.test(m[2]) === ordered) items.push({ text: m[3], sub: [] })
        else break
        i++
      }
      out.push({ kind: 'list', ordered, items })
      continue
    }
    const para: string[] = [line.trim()]
    i++
    while (i < lines.length && !startsBlock(lines[i], lines[i + 1])) para.push(lines[i++].trim())
    out.push({ kind: 'p', text: para.join(' ') })
  }
  return out
}

const RE_INLINE = /\*\*(.+?)\*\*|`([^`]+)`|\[([^\]]+)\]\(([^)\s]+)\)|\*([^*\s][^*]*?)\*/g

function inline(text: string, key: string): ReactNode[] {
  const out: ReactNode[] = []
  const re = new RegExp(RE_INLINE.source, 'g')
  let last = 0
  let k = 0
  let m: RegExpExecArray | null
  while ((m = re.exec(text))) {
    if (m.index > last) out.push(text.slice(last, m.index))
    const id = `${key}.${k++}`
    if (m[1] !== undefined) {
      out.push(
        <strong key={id} className="font-semibold text-ink">
          {inline(m[1], id)}
        </strong>
      )
    } else if (m[2] !== undefined) {
      out.push(
        <span key={id} className="font-medium text-ink tabular-nums">
          {m[2]}
        </span>
      )
    } else if (m[3] !== undefined) {
      const href = m[4]
      out.push(
        /^https?:\/\//.test(href) ? (
          <a key={id} href={href} target="_blank" rel="noreferrer" className="font-medium text-brand hover:underline">
            {inline(m[3], id)}
          </a>
        ) : (
          m[3]
        )
      )
    } else if (m[5] !== undefined) {
      out.push(<em key={id}>{inline(m[5], id)}</em>)
    }
    last = re.lastIndex
  }
  if (last < text.length) out.push(text.slice(last))
  return out
}

/** Status words in report tables become the same badges the rest of the app uses. */
function cell(text: string, key: string): ReactNode {
  const word = text.replace(/\*/g, '').trim().toUpperCase()
  if (word === 'OK' || word === 'VERIFIED') return <Badge>{text.replace(/\*/g, '')}</Badge>
  if (word === 'LIMITING' || word === 'DEFICIT' || word.startsWith('ESTIMATE'))
    return <Badge tone="warn">{text.replace(/\*/g, '')}</Badge>
  return inline(text, key)
}

const ALIGN = { left: 'text-left', right: 'text-right', center: 'text-center' } as const

export function Markdown({ text, className }: { text: string; className?: string }) {
  const blocks = parse(text)
  return (
    <div className={cx('text-sm leading-relaxed text-ink-2', className)}>
      {blocks.map((b, bi) => {
        const key = String(bi)
        const first = bi === 0
        switch (b.kind) {
          case 'h':
            if (b.level === 1)
              return (
                <h2 key={key} className={cx('text-lg font-bold tracking-tight text-ink', !first && 'mt-6')}>
                  {inline(b.text, key)}
                </h2>
              )
            if (b.level === 2)
              return (
                <h3
                  key={key}
                  className={cx('text-[15px] font-semibold text-ink', !first && 'mt-7 border-t border-line pt-5')}
                >
                  {inline(b.text, key)}
                </h3>
              )
            return (
              <h4 key={key} className={cx('text-sm font-semibold text-ink', !first && 'mt-4')}>
                {inline(b.text, key)}
              </h4>
            )
          case 'quote':
            return (
              <div
                key={key}
                className="mt-3 space-y-1 rounded-xl border-l-2 border-brand/50 bg-muted/60 px-4 py-3 text-xs leading-relaxed text-ink-3"
              >
                {b.lines.map((l, li) => (
                  <p key={li}>{inline(l, `${key}.${li}`)}</p>
                ))}
              </div>
            )
          case 'list': {
            const List = b.ordered ? 'ol' : 'ul'
            return (
              <List
                key={key}
                className={cx(
                  'mt-3 space-y-1.5 pl-5 marker:text-ink-3',
                  b.ordered ? 'list-decimal' : 'list-disc'
                )}
              >
                {b.items.map((it, ii) => (
                  <li key={ii} className="pl-1">
                    {inline(it.text, `${key}.${ii}`)}
                    {it.sub.length > 0 && (
                      <ul className="mt-1.5 list-[circle] space-y-1 pl-5 marker:text-ink-3">
                        {it.sub.map((s, si) => (
                          <li key={si} className="pl-1">
                            {inline(s, `${key}.${ii}.${si}`)}
                          </li>
                        ))}
                      </ul>
                    )}
                  </li>
                ))}
              </List>
            )
          }
          case 'table':
            return (
              <div key={key} className={cx(table.wrap, 'mt-3')}>
                <table className={table.table}>
                  <thead>
                    <tr className={table.headRow}>
                      {b.head.map((h, hi) => (
                        <th key={hi} className={cx(table.th, ALIGN[b.align[hi] ?? 'left'])}>
                          {inline(h, `${key}.h${hi}`)}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className={table.body}>
                    {b.rows.map((r, ri) => (
                      <tr key={ri}>
                        {r.map((c, ci) => (
                          <td
                            key={ci}
                            className={cx(
                              table.td,
                              'text-ink-2',
                              ALIGN[b.align[ci] ?? 'left'],
                              b.align[ci] === 'right' && 'whitespace-nowrap tabular-nums'
                            )}
                          >
                            {cell(c, `${key}.${ri}.${ci}`)}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )
          case 'hr':
            return <hr key={key} className="my-5 border-line" />
          case 'p':
            return (
              <p key={key} className="mt-3">
                {inline(b.text, key)}
              </p>
            )
        }
      })}
    </div>
  )
}
