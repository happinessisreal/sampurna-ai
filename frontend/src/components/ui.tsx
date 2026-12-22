/**
 * Shared UI building blocks. Every page uses these so cards, headings, badges,
 * numbered steps, chips and buttons look and behave the same everywhere.
 */
import { useState, type ComponentType, type ReactNode } from 'react'
import { bnNum } from '../i18n'
import type { Lang } from '../types'

export const cx = (...c: Array<string | false | null | undefined>) => c.filter(Boolean).join(' ')

type IconType = ComponentType<{ className?: string }>

/* ---------- Surfaces ---------- */

const CARD_TONES = {
  default: 'border-line bg-surface',
  brand: 'border-brand/30 bg-brand-soft/60',
  warn: 'border-warn/40 bg-warn-soft/60',
} as const

export function Card({
  children,
  className,
  tone = 'default',
  padded = true,
}: {
  children: ReactNode
  className?: string
  tone?: keyof typeof CARD_TONES
  padded?: boolean
}) {
  return (
    <section className={cx('rounded-2xl border', CARD_TONES[tone], padded && 'p-5 sm:p-6', className)}>
      {children}
    </section>
  )
}

/** Card title row: optional icon or leading element, title, subtitle, and right-hand actions. */
export function CardHeader({
  icon: Icon,
  lead,
  title,
  subtitle,
  hint,
  right,
  className,
  size = 'md',
}: {
  icon?: IconType
  lead?: ReactNode
  title: ReactNode
  subtitle?: ReactNode
  hint?: ReactNode
  right?: ReactNode
  className?: string
  size?: 'md' | 'sm'
}) {
  const hasLead = !!(Icon || lead)
  return (
    <div className={cx('mb-4 flex flex-wrap items-start justify-between gap-x-3 gap-y-2', className)}>
      <div className="min-w-0">
        <h3
          className={cx(
            'flex items-center gap-2 font-semibold text-ink',
            size === 'md' ? 'text-base' : 'text-sm'
          )}
        >
          {lead ?? (Icon && <Icon className="h-[18px] w-[18px] shrink-0 text-brand" aria-hidden />)}
          <span>{title}</span>
          {hint}
        </h3>
        {subtitle && (
          <p className={cx('mt-0.5 text-xs text-ink-3', hasLead && (lead ? 'pl-8' : 'pl-[26px]'))}>{subtitle}</p>
        )}
      </div>
      {right && <div className="flex shrink-0 flex-wrap items-center gap-2">{right}</div>}
    </div>
  )
}

/** Page title shown at the top of every tab. */
export function PageHeader({ title, subtitle, right }: { title: ReactNode; subtitle?: ReactNode; right?: ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
      <div className="max-w-3xl">
        <h1 className="text-2xl font-bold tracking-tight text-ink">{title}</h1>
        {subtitle && <p className="mt-1.5 text-sm leading-relaxed text-ink-2">{subtitle}</p>}
      </div>
      {right}
    </div>
  )
}

/** Small inner panel used for stats, settings and list rows inside cards. */
export function Tile({
  children,
  className,
  tone = 'default',
}: {
  children: ReactNode
  className?: string
  tone?: 'default' | 'good' | 'bad'
}) {
  return (
    <div
      className={cx(
        'rounded-xl border p-3.5',
        tone === 'default' && 'border-line bg-canvas',
        tone === 'good' && 'border-brand/25 bg-brand-soft',
        tone === 'bad' && 'border-danger/30 bg-danger-soft',
        className
      )}
    >
      {children}
    </div>
  )
}

/** A labelled number: label on top, big value, optional footer (usually a Badge). */
export function Stat({
  label,
  value,
  hint,
  footer,
  tone = 'default',
  align = 'left',
}: {
  label: ReactNode
  value: ReactNode
  hint?: ReactNode
  footer?: ReactNode
  tone?: 'default' | 'good' | 'bad'
  align?: 'left' | 'center'
}) {
  return (
    <Tile tone={tone} className={align === 'center' ? 'text-center' : undefined}>
      <div
        className={cx(
          'flex items-center text-xs font-medium',
          align === 'center' && 'justify-center',
          tone === 'good' ? 'text-brand' : tone === 'bad' ? 'text-danger' : 'text-ink-3'
        )}
      >
        {label}
        {hint}
      </div>
      <div
        className={cx(
          'mt-1 text-xl font-semibold tracking-tight tabular-nums sm:text-2xl',
          tone === 'good' ? 'text-brand' : tone === 'bad' ? 'text-danger' : 'text-ink'
        )}
      >
        {value}
      </div>
      {footer && <div className="mt-2">{footer}</div>}
    </Tile>
  )
}

/** Headline number card used in the KPI row at the top of analysis pages. */
export function Kpi({
  label,
  value,
  hint,
  footer,
}: {
  label: ReactNode
  value: ReactNode
  hint?: ReactNode
  footer?: ReactNode
}) {
  return (
    <section className="rounded-2xl border border-line bg-surface p-4 sm:p-5">
      <div className="flex items-center text-xs font-medium text-ink-3">
        {label}
        {hint}
      </div>
      <div className="mt-1.5 text-2xl font-semibold tracking-tight text-ink tabular-nums">{value}</div>
      {footer && <div className="mt-2">{footer}</div>}
    </section>
  )
}

/** Theme-aware chart colours (SVG attributes cannot use CSS variables directly). */
export function chartColors(cssVar: (name: string) => string) {
  return {
    grid: cssVar('--c-line'),
    axis: cssVar('--c-ink-3'),
    ink: cssVar('--c-ink'),
    surface: cssVar('--c-surface'),
    brand: cssVar('--c-brand-solid'),
    brandText: cssVar('--c-brand'),
    warn: cssVar('--c-warn'),
    muted: cssVar('--c-muted'),
  }
}

export function EmptyState({ icon: Icon, children }: { icon?: IconType; children: ReactNode }) {
  return (
    <Card className="flex flex-col items-center gap-3 py-14 text-center text-sm text-ink-2">
      {Icon && (
        <span className="flex h-11 w-11 items-center justify-center rounded-full bg-muted text-ink-3">
          <Icon className="h-5 w-5" />
        </span>
      )}
      <div className="max-w-md">{children}</div>
    </Card>
  )
}

/* ---------- Small elements ---------- */

const BADGE_TONES = {
  brand: 'bg-brand-soft text-brand',
  teal: 'bg-teal-soft text-teal',
  warn: 'bg-warn-soft text-warn-ink',
  danger: 'bg-danger-soft text-danger-ink',
  neutral: 'bg-muted text-ink-2',
} as const

export function Badge({
  tone = 'brand',
  icon: Icon,
  children,
  className,
  size = 'md',
}: {
  tone?: keyof typeof BADGE_TONES
  icon?: IconType
  children: ReactNode
  className?: string
  /** sm sits inside a line of text without making it taller. */
  size?: 'sm' | 'md'
}) {
  return (
    <span
      className={cx(
        'inline-flex items-center gap-1 rounded-full text-[11px] leading-5 font-semibold whitespace-nowrap',
        size === 'md' ? 'px-2.5 py-0.5' : 'px-2',
        BADGE_TONES[tone],
        className
      )}
    >
      {Icon && <Icon className="h-3 w-3 shrink-0" />}
      {children}
    </span>
  )
}

/** A number centred inside a circle — used for every numbered step or list in the app. */
export function NumberBadge({
  n,
  lang,
  size = 'md',
  tone = 'solid',
}: {
  n: number
  lang: Lang
  size?: 'sm' | 'md'
  tone?: 'solid' | 'soft'
}) {
  return (
    <span
      aria-hidden
      className={cx(
        'num-badge',
        size === 'md' ? 'h-6 w-6 text-xs' : 'h-5 w-5 text-[11px]',
        tone === 'solid' ? 'bg-brand-solid text-on-brand' : 'bg-brand-soft text-brand'
      )}
    >
      <span className="num-badge-glyph">{bnNum(n, lang)}</span>
    </span>
  )
}

/** A toggleable pill. */
export function Chip({
  active = false,
  activeTone = 'brand',
  onClick,
  children,
  title,
}: {
  active?: boolean
  activeTone?: 'brand' | 'danger'
  onClick?: () => void
  children: ReactNode
  title?: string
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      title={title}
      aria-pressed={active}
      className={cx(
        'inline-flex items-center gap-1 rounded-full border px-3 py-1 text-xs font-medium whitespace-nowrap transition',
        active
          ? activeTone === 'danger'
            ? 'border-danger/50 bg-danger-soft text-danger-ink'
            : 'border-brand/50 bg-brand-soft text-brand'
          : 'border-line-strong bg-surface text-ink-2 hover:border-brand hover:text-ink'
      )}
    >
      {children}
    </button>
  )
}

/** Two or more mutually exclusive options. */
export function Segmented<T extends string>({
  value,
  options,
  onChange,
  size = 'md',
}: {
  value: T
  options: ReadonlyArray<readonly [T, ReactNode]>
  onChange: (v: T) => void
  /** md: compact settings control; lg: 44 px, same height as the text inputs and steppers. */
  size?: 'md' | 'lg'
}) {
  return (
    <div
      className="grid gap-1 rounded-xl bg-muted p-1"
      style={{ gridTemplateColumns: `repeat(${options.length}, minmax(0, 1fr))` }}
    >
      {options.map(([v, label]) => (
        <button
          key={v}
          type="button"
          aria-pressed={value === v}
          onClick={() => onChange(v)}
          className={cx(
            'rounded-lg px-2 font-semibold transition',
            size === 'lg' ? 'py-2 text-sm' : 'py-1.5 text-xs',
            value === v ? 'bg-surface text-brand shadow-sm' : 'text-ink-2 hover:text-ink'
          )}
        >
          {label}
        </button>
      ))}
    </div>
  )
}

/** Field label used above inputs and controls. */
export function FieldLabel({ children, right }: { children: ReactNode; right?: ReactNode }) {
  return (
    <div className="mb-1.5 flex items-center justify-between gap-2 text-xs font-medium text-ink-2">
      <span className="flex items-center">{children}</span>
      {right}
    </div>
  )
}

export const btn = {
  primary:
    'inline-flex items-center justify-center gap-2 rounded-xl bg-brand-solid px-4 py-2 text-sm font-semibold text-on-brand transition hover:bg-brand-solid-hover disabled:cursor-not-allowed disabled:opacity-60',
  secondary:
    'inline-flex items-center justify-center gap-1.5 rounded-xl border border-line-strong bg-surface px-3 py-1.5 text-xs font-semibold text-ink-2 transition hover:border-brand hover:text-brand disabled:cursor-not-allowed disabled:opacity-60',
  link: 'font-semibold text-brand underline decoration-brand/40 underline-offset-2 hover:decoration-brand',
}

export const inputCls =
  'rounded-xl border border-line-strong bg-canvas px-3 py-2 text-sm text-ink outline-none transition placeholder:text-ink-3 focus:border-brand focus:bg-surface focus:ring-2 focus:ring-brand/20'

/**
 * Number box that can be cleared and retyped. Only values inside min–max are reported;
 * an empty or out-of-range box reports undefined and turns red until it is corrected.
 */
export function NumberInput({
  value,
  onChange,
  min,
  max,
  className,
  ...rest
}: {
  value: number | undefined
  onChange: (v: number | undefined) => void
  min: number
  max: number
  className?: string
  step?: number
  placeholder?: string
  'aria-label'?: string
}) {
  const [draft, setDraft] = useState<string | null>(null)
  const ok = (s: string) => s !== '' && Number(s) >= min && Number(s) <= max
  const bad = draft !== null && draft !== '' && !ok(draft)
  return (
    <input
      {...rest}
      type="number"
      inputMode="decimal"
      min={min}
      max={max}
      aria-invalid={bad || undefined}
      value={draft ?? value ?? ''}
      onChange={(e) => {
        const s = e.target.value.replace(/^0+(?=\d)/, '')
        setDraft(s)
        onChange(ok(s) ? Number(s) : undefined)
      }}
      onBlur={() => !bad && setDraft(null)}
      className={cx(className, bad && 'text-danger!')}
    />
  )
}

/** Table header cell / row classes shared by every data table. */
export const table = {
  wrap: 'overflow-x-auto',
  table: 'w-full text-left text-xs',
  headRow: 'bg-muted text-ink-2',
  th: 'px-3 py-2 font-semibold whitespace-nowrap first:rounded-l-lg last:rounded-r-lg',
  body: 'divide-y divide-line',
  td: 'px-3 py-2.5 align-middle',
}

/** Placeholder shown while a card's numbers are loading (instead of an empty or flashing card). */
export function Skeleton({ className }: { className?: string }) {
  return <div aria-hidden className={cx('animate-pulse rounded-2xl border border-line bg-muted/70', className)} />
}

/** Label, value and a bar showing how much of a target is met (100 % = full bar). */
export function Meter({
  label,
  value,
  pct,
  good = 60,
  compact = false,
}: {
  label: ReactNode
  value: ReactNode
  /** Percent of the target met. */
  pct: number
  /** At or above this percent the bar is green, below it amber. */
  good?: number
  compact?: boolean
}) {
  return (
    <div>
      <div className={cx('flex items-baseline justify-between gap-2', compact ? 'text-xs' : 'text-sm')}>
        <span className="text-ink-2">{label}</span>
        <span className="font-medium text-ink tabular-nums">{value}</span>
      </div>
      <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-muted">
        <div
          className={cx('h-full rounded-full', pct >= good ? 'bg-brand-solid' : 'bg-warn')}
          style={{ width: `${Math.max(2, Math.min(100, pct))}%` }}
        />
      </div>
    </div>
  )
}
