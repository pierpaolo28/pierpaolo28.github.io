// Agent-native WebMCP tool registration (progressive enhancement).
// Loaded ONLY when `navigator.modelContext` is present in the browser—zero
// bytes fetched on browsers without WebMCP and zero visual UI overhead.

import { loadSemantic, searchSemantic } from './semantic.js';

export function registerWebMCP() {
  const mc = navigator.modelContext;
  if (!mc || typeof mc.registerTool !== 'function') return;

  try {
    mc.registerTool({
      name: 'ppiconsulting_search_archive',
      description: 'Search Pier Paolo Ippolito\'s essays, tips, open-source projects, publications, and book notes on ppiconsulting.dev by topic.',
      inputSchema: {
        type: 'object',
        properties: {
          query: { type: 'string', description: 'Topic, technology, or question to search for.' },
          limit: { type: 'integer', description: 'Maximum number of results (1-15, default 6).' },
        },
        required: ['query'],
      },
      annotations: { readOnlyHint: true },
      async execute({ query, limit = 6 }) {
        const data = await loadSemantic();
        const hits = searchSemantic(data, String(query || ''), { limit: Math.min(Math.max(1, Number(limit) || 6), 15) });
        return {
          results: hits.map((h) => ({
            title: h.title,
            url: new URL(h.url, location.origin).href,
            kind: h.kind,
            year: h.year,
            readingMinutes: h.minutes,
            concepts: h.concepts,
          })),
        };
      },
    });
  } catch { /* ignore unsupported schema or duplicate registration */ }
}
