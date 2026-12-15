import { useEffect, useState } from 'react'
import { ChevronDown, CodeXml } from 'lucide-react'
import { api } from '../api'
import { num } from '../fmt'
import { COPY } from '../i18n'
import { Badge, Card } from './ui'
import type { Lang, McpManifest } from '../types'

/** Collapsed panel describing the MCP server, for teams connecting their own AI tools. */
export function DeveloperTools({ lang }: { lang: Lang }) {
  const t = COPY[lang]
  const tr = (en: string, bn: string) => (lang === 'bn' ? bn : en)
  const [mcp, setMcp] = useState<McpManifest | null>(null)

  useEffect(() => {
    api.mcpManifest().then(setMcp).catch(() => setMcp(null))
  }, [])

  return (
    <Card padded={false}>
      <details className="group">
        <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-5 py-4 sm:px-6 [&::-webkit-details-marker]:hidden">
          <span className="flex items-center gap-2 text-base font-semibold text-ink">
            <CodeXml className="h-[18px] w-[18px] text-brand" aria-hidden />
            {t.mcp_title}
          </span>
          <span className="flex items-center gap-2">
            {mcp && (
              <Badge tone="neutral">
                {num(mcp.tool_count, lang)} {tr('tools', 'টুল')}
              </Badge>
            )}
            <ChevronDown className="h-4 w-4 text-ink-3 transition group-open:rotate-180" />
          </span>
        </summary>
        <div className="space-y-4 border-t border-line px-5 py-5 sm:px-6">
          <p className="text-sm text-ink-2">
            {tr(
              'Connect your own AI tools (Claude, Cursor and others) to the same calculators through the Model Context Protocol.',
              'Model Context Protocol (MCP)-এর মাধ্যমে আপনার নিজের AI টুল (Claude, Cursor ইত্যাদি) একই ক্যালকুলেটরের সাথে যুক্ত করুন।'
            )}
          </p>
          {mcp && (
            <ul className="space-y-2">
              {mcp.tools.map((tool) => (
                <li key={tool.name} className="rounded-xl border border-line bg-canvas p-3">
                  <div className="font-code text-xs font-medium text-ink">
                    {tool.name}({tool.args.join(', ')})
                  </div>
                  <p className="mt-1 text-xs text-ink-3">{tool.description}</p>
                </li>
              ))}
            </ul>
          )}
          <div>
            <div className="mb-1.5 text-xs font-medium text-ink-2">{tr('Client configuration', 'ক্লায়েন্ট কনফিগারেশন')}</div>
            <pre className="font-code overflow-x-auto rounded-xl bg-muted p-3 text-xs text-ink-2">
              {JSON.stringify(
                {
                  mcpServers: {
                    'sampurna-formulation-mcp': { command: 'uv', args: ['run', 'python', '-m', 'backend.mcp_server'] },
                  },
                },
                null,
                2
              )}
            </pre>
          </div>
        </div>
      </details>
    </Card>
  )
}
