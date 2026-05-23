/**
 * Nimble API client for hank-tokensand.
 *
 * Powers autonomous web research during judging:
 *   1. Extracts the team's GitHub README to read what their agent actually does
 *   2. Searches the web for project context
 *   3. Auto-scores Autonomy (0–5) from real signals in the repo content
 *
 * Base URL: https://sdk.nimbleway.com/v1
 * Auth:     Authorization: Bearer NIMBLE_API_KEY
 */

const BASE = 'https://sdk.nimbleway.com/v1';

function nimbleHeaders(): Record<string, string> {
  const key = process.env.NIMBLE_API_KEY;
  if (!key) throw new Error('NIMBLE_API_KEY must be set');
  return {
    'Authorization': `Bearer ${key}`,
    'Content-Type': 'application/json',
  };
}

// ── Search ────────────────────────────────────────────────────────────────────

export type SearchResult = {
  title: string;
  url: string;
  snippet: string;
};

export async function nimbleSearch(
  query: string,
  limit = 5,
): Promise<SearchResult[]> {
  const res = await fetch(`${BASE}/search`, {
    method: 'POST',
    headers: nimbleHeaders(),
    body: JSON.stringify({ query, limit }),
  });

  if (!res.ok) {
    console.error(`[nimble] search failed ${res.status}`);
    return [];
  }

  const data = await res.json() as { results?: SearchResult[] };
  return data.results ?? [];
}

// ── Extract ───────────────────────────────────────────────────────────────────

export type ExtractResult = {
  url: string;
  text: string;
  html?: string;
};

export async function nimbleExtract(url: string): Promise<ExtractResult | null> {
  const res = await fetch(`${BASE}/extract`, {
    method: 'POST',
    headers: nimbleHeaders(),
    body: JSON.stringify({ url, render: false }),
  });

  if (!res.ok) {
    console.error(`[nimble] extract failed ${res.status} for ${url}`);
    return null;
  }

  const data = await res.json() as { text?: string; html?: string };
  return { url, text: data.text ?? '', html: data.html };
}

// ── Project research ──────────────────────────────────────────────────────────

export type ProjectResearch = {
  readmeText: string;
  searchSnippets: string[];
  autonomyScore: number;   // 0–5, auto-scored from signals
  autonomyReason: string;  // human-readable explanation
};

/**
 * Research a submitted project using Nimble.
 * Extracts the GitHub README and searches for project context,
 * then auto-scores Autonomy (0–5) from real signals.
 */
async function fetchRawReadme(githubUrl: string): Promise<string> {
  const base = githubUrl.replace(/\.git$/, '').replace(/\/$/, '');
  const match = base.match(/github\.com\/([^/]+\/[^/]+)/i);
  if (match) {
    for (const branch of ['main', 'master']) {
      try {
        const res = await fetch(`https://raw.githubusercontent.com/${match[1]}/${branch}/README.md`);
        if (res.ok) {
          const text = await res.text();
          if (text.trim().length > 20) return text;
        }
      } catch { /* try next */ }
    }
  }
  const result = await nimbleExtract(githubUrl);
  return result?.text ?? '';
}

export async function nimbleResearchProject(
  githubUrl: string,
  teamName: string,
): Promise<ProjectResearch> {
  const [readmeText, searchResults] = await Promise.all([
    fetchRawReadme(githubUrl),
    nimbleSearch(`${teamName} agentic engineering autonomous agent hackathon 2026`, 3),
  ]);
  const searchSnippets = searchResults.map((r: SearchResult) => r.snippet);

  // Auto-score Autonomy from README content
  const { score, reason } = scoreAutonomy(readmeText, searchSnippets);

  return {
    readmeText,
    searchSnippets,
    autonomyScore: score,
    autonomyReason: reason,
  };
}

// ── Autonomy auto-scorer ──────────────────────────────────────────────────────

const AUTONOMY_SIGNALS: Array<{ pattern: RegExp; weight: number; label: string }> = [
  // Agent acts on its own
  { pattern: /autonomous(ly)?|no\s+manual|without\s+intervention|on\s+its\s+own/i, weight: 1.0, label: 'autonomous action' },
  // Real-time / event-driven
  { pattern: /real[\s-]time|live\s+data|event[\s-]driven|trigger|webhook|schedule|cron/i, weight: 0.8, label: 'real-time / event-driven' },
  // Takes real actions on the web
  { pattern: /publish(es|ed)?|post(s|ed)?|tweet(s|ed)?|send(s|ing)?|transact(s|ed)?|execut(es|ed)?|deploy(s|ed)?/i, weight: 0.8, label: 'real actions' },
  // Payment rails (strong autonomy signal per hackathon criteria)
  { pattern: /x402|mpp|multi[\s-]party\s+pay|cdp|agentic\.market|micropay/i, weight: 1.0, label: 'payment rails' },
  // Grounded in real sources
  { pattern: /web\s+search|scrape|crawl|fetch|real\s+source|live\s+source|nimble/i, weight: 0.7, label: 'live data sources' },
  // Multi-step reasoning
  { pattern: /orchestrat|pipeline|workflow|multi[\s-]step|agent\s+loop|feedback\s+loop/i, weight: 0.5, label: 'orchestration / pipeline' },
  // Monitoring
  { pattern: /monitor(s|ing)?|watch(es|ing)?|poll(s|ing)?|alert(s|ed)?/i, weight: 0.5, label: 'monitoring' },
];

function scoreAutonomy(readmeText: string, searchSnippets: string[]): { score: number; reason: string } {
  const combined = `${readmeText}\n${searchSnippets.join('\n')}`;
  const hits: string[] = [];
  let total = 0;

  for (const signal of AUTONOMY_SIGNALS) {
    if (signal.pattern.test(combined)) {
      hits.push(signal.label);
      total += signal.weight;
    }
  }

  // Normalize to 1–5 scale (0 signals → 1, max signals → 5)
  const maxPossible = AUTONOMY_SIGNALS.reduce((s, x) => s + x.weight, 0);
  const normalized = 1 + Math.min(4, (total / maxPossible) * 4);
  const score = Math.round(normalized * 2) / 2; // round to nearest 0.5

  const reason = hits.length > 0
    ? `Autonomy signals found: ${hits.join(', ')}`
    : 'No clear autonomy signals found in README';

  return { score, reason };
}
