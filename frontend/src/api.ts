import type {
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

/* ---------- Pilot / community features (backend/community.py) ---------- */

const post = <T>(url: string, body: unknown, method = 'POST') =>
  jsonReq<T>(url, { method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })

export type Condition = 'none' | 'anaemia' | 'diabetes' | 'kidney' | 'pregnancy_t1' | 'pregnancy_t2' | 'pregnancy_t3'
export interface ClientRecord {
  id: string
  name: string
  notes: string
  condition: Condition
  plan: Record<string, unknown>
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
  clients: () => jsonReq<ClientRecord[]>('/api/clients'),
  createClient: (c: Pick<ClientRecord, 'name' | 'notes' | 'condition' | 'plan'>) => post<ClientRecord>('/api/clients', c),
  updateClient: (id: string, c: Pick<ClientRecord, 'name' | 'notes' | 'condition' | 'plan'>) =>
    post<ClientRecord>(`/api/clients/${encodeURIComponent(id)}`, c, 'PUT'),
  deleteClient: (id: string) => jsonReq<{ ok: boolean }>(`/api/clients/${encodeURIComponent(id)}`, { method: 'DELETE' }),
}
