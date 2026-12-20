// Agent-native WebMCP tool registration (progressive enhancement).
// Loaded ONLY when `navigator.modelContext` is present in the browser—zero
// bytes fetched on browsers without WebMCP and zero visual UI overhead.

import { loadSemantic, searchSemantic, buildStudyTrack, matchServices, SERVICE_TRACKS } from './semantic.js';

export function registerWebMCP() {
  const mc = navigator.modelContext;
  if (!mc) return;

  const register = (tool) => {
    try {
      if (typeof mc.registerTool === 'function') mc.registerTool(tool);
    } catch { /* ignore unsupported schema or duplicate registration */ }
  };

  register({
    name: 'ppiconsulting_search_archive',
    description: 'Search Pier Paolo Ippolito\'s essays, tips, open-source projects, publications, and book notes on ppiconsulting.dev by concept or topic.',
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

  register({
    name: 'ppiconsulting_build_study_track',
    description: 'Assemble a sequenced reading track across Pier Paolo Ippolito\'s essays, tips, projects, and book notes fitting a time budget in minutes.',
    inputSchema: {
      type: 'object',
      properties: {
        goal: { type: 'string', description: 'Learning goal or topic (e.g. "AI agents evaluation", "causal ML").' },
        budgetMinutes: { type: 'integer', description: 'Target reading time in minutes (default 45).' },
      },
      required: ['goal'],
    },
    annotations: { readOnlyHint: true },
    async execute({ goal, budgetMinutes = 45 }) {
      const data = await loadSemantic();
      const track = buildStudyTrack(data, String(goal || ''), Math.max(10, Number(budgetMinutes) || 45));
      return {
        totalMinutes: track.totalMinutes,
        items: track.items.map((it) => ({
          role: it.role,
          title: it.title,
          url: new URL(it.url, location.origin).href,
          kind: it.kind,
          readingMinutes: it.minutes,
        })),
      };
    },
  });

  register({
    name: 'ppiconsulting_match_service',
    description: 'Match a consulting, writing, speaking, or startup mentoring inquiry to Pier Paolo Ippolito\'s collaboration services and relevant archive work.',
    inputSchema: {
      type: 'object',
      properties: {
        brief: { type: 'string', description: '1-2 sentence description of the project, talk, or mentoring request.' },
      },
      required: ['brief'],
    },
    annotations: { readOnlyHint: true },
    async execute({ brief }) {
      const data = await loadSemantic();
      const res = matchServices(data, String(brief || ''));
      if (!res) return { availableTracks: SERVICE_TRACKS.map((t) => ({ title: t.title, summary: t.summary })) };
      return {
        primaryTrack: res.primary.title,
        secondaryTrack: res.secondary?.title || null,
        summary: res.primary.summary,
        relevantWork: res.proof.map((p) => ({
          title: p.title,
          url: new URL(p.url, location.origin).href,
          kind: p.kind,
          year: p.year,
        })),
        contactUrl: new URL(`/contact/?subject=${encodeURIComponent(res.subject)}&message=${encodeURIComponent(res.draft)}`, location.origin).href,
        bookingUrl: 'https://cal.com/pierpaolo28',
      };
    },
  });
}
