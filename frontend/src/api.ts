import type {
  CombosResponse,
  EconomicsRequest,
  FormulateAgentResponse,
  HealthInfo,
  Ingredient,
  McpManifest,
  OptimizeRequest,
  OptimizeResponse,
  ParetoResponse,
  Preset,
  RagHit,
  VisionInspectResponse,
} from './types'
import type { Chart } from './components/nutritionist/chart'

async function jsonReq<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, init)
  if (!res.ok) {
    const txt = await res.text()
    throw new Error(`HTTP ${res.status}: ${txt}`)
  }
  return (await res.json()) as T
}

export const api = {
  health: () => jsonReq<HealthInfo>('/api/health'),
  presets: () => jsonReq<Preset[]>('/api/presets'),
  ingredients: () =>
    jsonReq<{ plant_ingredients: Ingredient[]; baselines: Ingredient[] }>('/api/ingredients'),
  mcpManifest: () => jsonReq<McpManifest>('/api/mcp-manifest'),
  papers: (q?: string) =>
    jsonReq<{ papers?: Array<Record<string, string | null>>; hits?: RagHit[] }>(
      q ? `/api/papers?q=${encodeURIComponent(q)}&top_k=4` : '/api/papers'
    ),
  optimize: (req: OptimizeRequest) =>
    jsonReq<OptimizeResponse>('/api/optimize', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(req),
    }),
  scoreDirect: (
    grams_by_id: Record<string, number>,
    standard: string,
    price_tier: string,
    price_overrides: Record<string, number>,
    economics: EconomicsRequest
  ) =>
    jsonReq<OptimizeResponse>('/api/score', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ grams_by_id, standard, price_tier, price_overrides, economics }),
    }),
  dishes: (req: {
    protein_g: number
    price_tier: string
    excluded_allergens: string[]
    exclude_ids: string[]
    price_overrides: Record<string, number>
  }) =>
    jsonReq<{
      dishes: Array<{
        id: string
        name_en: string
        name_bn: string
        kind: 'plant' | 'fish' | 'egg' | 'chicken'
        staple: 'white_rice' | 'wheat_atta'
        score: NonNullable<OptimizeResponse['score']>
        chicken: { cost: number; co2: number }
      }>
    }>('/api/dishes', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(req),
    }),
  combos: (price_tier: string, avoid: string[] = []) =>
    jsonReq<CombosResponse>(
      `/api/combos?price_tier=${encodeURIComponent(price_tier)}&avoid=${encodeURIComponent(avoid.join(','))}`
    ),
  /** Names the foods in a picture (a data URL). */
  scan: (image: string) =>
    jsonReq<ScanResult>('/api/scan', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ image }) }),
  advisor: (question: string, image?: string, report?: AdvisorReport) =>
    jsonReq<AdvisorResponse>('/api/advisor', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ question, image, report }),
    }),
  pareto: (req: OptimizeRequest) =>
    jsonReq<ParetoResponse>('/api/pareto', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(req),
    }),
  runAgents: (brief: string, standard: string, price_tier: string, language: string) =>
    jsonReq<FormulateAgentResponse>('/api/agent/formulate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ brief, standard, price_tier, language }),
    }),
  inspectVision: async (sampleId: string, blendContext: string, file?: File | null) => {
    const fd = new FormData()
    fd.append('sample_id', sampleId)
    fd.append('blend_context', blendContext)
    if (file) fd.append('file', file)
    return jsonReq<VisionInspectResponse>('/api/vision/inspect', { method: 'POST', body: fd })
  },
  reportMarkdown: (payload: {
    product_name: string
    product_format: string
    target_customer: string
    grams_by_id: Record<string, number>
    standard: string
    price_tier: string
    price_overrides: Record<string, number>
    economics: EconomicsRequest
  }) =>
    jsonReq<{ markdown: string }>('/api/report', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }),
}

export interface ScanResult {
  kind: 'ingredients' | 'meal' | 'menu' | 'receipt' | 'medical' | 'other'
  items: Array<{ id: string | null; name_en: string; name_bn: string }>
}

/** The photo report's own figures, sent with the question so that the written answer agrees with them. */
export interface AdvisorReport {
  foods: string[]
  /** Share of the daily need, in %. */
  need_pct: Record<string, number>
  low: string[]
}

export interface AdvisorResponse {
  advice: {
    answer: string
    foods: string[]
    protein_g_per_day: number | null
    weekly_cost_bdt: number | null
    within_budget: boolean | null
  }
  framework: string
  model: string | null
  tools_called: string[]
  fallback_reason?: string
  latency_ms: number
}

/* ---------- Pilot / community features (backend/community.py) ---------- */

const post = <T>(url: string, body: unknown, method = 'POST') =>
  jsonReq<T>(url, { method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })

export type Condition = 'none' | 'anaemia' | 'diabetes' | 'kidney' | 'pregnancy_t1' | 'pregnancy_t2' | 'pregnancy_t3'
export type ReviewStatus = 'draft' | 'pending' | 'changes' | 'approved'
export interface ClientRecord {
  id: string
  name: string
  notes: string
  condition: Condition
  plan: Record<string, unknown>
  status: ReviewStatus
  message: string
  /** Opens the client's own page, where only an approved chart is shown. */
  token: string
  created: number
  updated: number
}
export interface PriceMeta {
  updated: string | null
  source: string
  age_days: number | null
  stale: boolean
  stale_after_days: number
}

export const community = {
  savePlan: (data: unknown, kind: 'household' | 'client' | 'canteen' = 'household') =>
    post<{ id: string }>('/api/plans', { kind, data }),
  getPlan: (id: string) => jsonReq<{ id: string; kind: string; data: Record<string, unknown> }>(`/api/plans/${encodeURIComponent(id)}`),
  feedback: (b: { dish: string; rating: 1 | -1; reason?: string; comment?: string; plan_id?: string; lang: 'bn' | 'en' }) =>
    post<{ ok: boolean }>('/api/feedback', b),
  feedbackSummary: () =>
    jsonReq<{ dishes: Array<{ dish: string; up: number; down: number }>; reasons: Record<string, number> }>('/api/feedback/summary'),
  reportPrice: (ingredient_id: string, price: number, place?: string) =>
    post<{ ok: boolean }>('/api/price-reports', { ingredient_id, price, place }),
  priceReports: () =>
    jsonReq<{ days: number; foods: Record<string, { median: number; reports: number }> }>('/api/price-reports/summary'),
  priceMeta: () => jsonReq<PriceMeta>('/api/prices/meta'),
}

/** A nutritionist's private client list. The workspace key opens it; the server refuses requests without it. */
type ClientBody = Pick<ClientRecord, 'name' | 'notes' | 'condition' | 'plan'> & {
  status?: ReviewStatus
  message?: string
  chart?: Chart
  reviewer?: string
}
const withKey = <T>(key: string, path = '', method = 'GET', body?: unknown) =>
  jsonReq<T>(`/api/clients${path}`, {
    method,
    headers: { 'X-Workspace-Key': key, ...(body ? { 'Content-Type': 'application/json' } : {}) },
    ...(body ? { body: JSON.stringify(body) } : {}),
  })
export const clientList = {
  open: () => post<{ key: string }>('/api/clients/workspace', {}),
  code: (key: string) => withKey<{ code: string }>(key, '/workspace'),
  list: (key: string) => withKey<ClientRecord[]>(key),
  create: (key: string, c: ClientBody) => withKey<ClientRecord>(key, '', 'POST', c),
  update: (key: string, id: string, c: ClientBody) => withKey<ClientRecord>(key, `/${encodeURIComponent(id)}`, 'PUT', c),
  remove: (key: string, id: string) => withKey<{ ok: boolean }>(key, `/${encodeURIComponent(id)}`, 'DELETE'),
}

export interface ReviewAnswer {
  name: string
  status: Exclude<ReviewStatus, 'draft'>
  message: string
  reviewer: string
  decided: number | null
  chart: Chart | null
}
/** A family sends its plan to a nutritionist and reads the answer with a private token. */
export const reviews = {
  send: (b: { code: string; name: string; note: string; plan: unknown; consent: boolean }) => post<{ token: string }>('/api/reviews', b),
  read: (token: string) => jsonReq<ReviewAnswer>(`/api/reviews/${encodeURIComponent(token)}`),
}

export type PilotRole = 'family' | 'student' | 'nutritionist' | 'canteen'
export interface PilotSummary {
  signups: Record<PilotRole, number>
  targets: Record<PilotRole, [number, number] | null>
  checkins: {
    count: number
    avg_ease: number | null
    followed: Record<string, number>
    affordable: Record<string, number>
  }
}

export const pilot = {
  summary: () => jsonReq<PilotSummary>('/api/pilot/summary'),
  signup: (b: {
    role: PilotRole
    contact: string
    name?: string
    area?: string
    household_size?: number
    note?: string
    consent: boolean
    lang: 'bn' | 'en'
  }) => post<{ ok: boolean }>('/api/pilot/signup', b),
  checkin: (b: {
    ease: number
    followed?: 'yes' | 'partly' | 'no'
    affordable?: 'yes' | 'no'
    comment?: string
    role?: PilotRole
    lang: 'bn' | 'en'
  }) => post<{ ok: boolean }>('/api/pilot/checkin', b),
}
