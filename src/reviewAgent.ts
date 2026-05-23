/**
 * Review Agent — `/review <github_url>` command.
 *
 * Uses Nimble to deep-scan a public GitHub repo, then scores the submission
 * against all 5 judging criteria and returns a structured go/no-go verdict.
 *
 * Unlike judgeAgent (which runs on confirmed submissions), reviewAgent is a
 * self-service pre-submission tool any participant can call at any time.
 */

import { nimbleExtract, nimbleSearch, SearchResult } from './nimble';

// ── GitHub README fetcher ─────────────────────────────────────────────────────
// GitHub pages are JS-rendered so Nimble extract returns nothing.
// Raw content is always plain text and needs no scraping.

function toRawReadmeUrls(githubUrl: string): string[] {
  // Normalise: strip trailing slashes and .git
  const base = githubUrl.replace(/\.git$/, '').replace(/\/$/, '');
  const match = base.match(/github\.com\/([^/]+\/[^/]+)/i);
  if (!match) return [];
  const ownerRepo = match[1];
  return [
    `https://raw.githubusercontent.com/${ownerRepo}/main/README.md`,
    `https://raw.githubusercontent.com/${ownerRepo}/master/README.md`,
  ];
}

async function fetchReadme(githubUrl: string): Promise<string> {
  // Try raw README URLs first — fast, free, no Nimble quota used
  for (const url of toRawReadmeUrls(githubUrl)) {
    try {
      const res = await fetch(url);
      if (res.ok) {
        const text = await res.text();
        if (text.trim().length > 20) return text;
      }
    } catch { /* try next */ }
  }
  // Fall back to Nimble extract (handles non-standard branches / monorepos)
  const result = await nimbleExtract(githubUrl);
  return result?.text ?? '';
}

const GO_THRESHOLD = 70; // out of 100 — "ready to submit"

// ── Signal banks ──────────────────────────────────────────────────────────────

const AUTONOMY_SIGNALS: Array<{ pattern: RegExp; weight: number; label: string; tip: string }> = [
  { pattern: /autonomous(ly)?|no\s+manual|without\s+intervention|on\s+its\s+own/i,                weight: 1.0, label: 'autonomous action',      tip: 'Describe in your README how the agent acts without manual intervention.' },
  { pattern: /real[\s-]time|live\s+data|event[\s-]driven|trigger|webhook|schedule|cron/i,          weight: 0.8, label: 'real-time / event-driven', tip: 'Add a section on how your agent responds to events or schedules tasks.' },
  { pattern: /publish(es|ed)?|post(s|ed)?|tweet(s|ed)?|send(s|ing)?|transact(s|ed)?|execut(es|ed)?|deploy(s|ed)?/i, weight: 0.8, label: 'real actions',          tip: 'Document what real actions your agent takes (publish, send, transact).' },
  { pattern: /x402|mpp|multi[\s-]party\s+pay|cdp|agentic\.market|micropay/i,                      weight: 1.0, label: 'payment rails',            tip: 'Integrate x402, MPP, CDP, or agentic.market for maximum autonomy signal.' },
  { pattern: /web\s+search|scrape|crawl|fetch|real\s+source|live\s+source|nimble/i,                weight: 0.7, label: 'live data sources',        tip: 'Mention your live data sources (Nimble search/extract, APIs, etc.).' },
  { pattern: /orchestrat|pipeline|workflow|multi[\s-]step|agent\s+loop|feedback\s+loop/i,          weight: 0.5, label: 'orchestration / pipeline', tip: 'Describe the multi-step workflow or agent loop in your README.' },
  { pattern: /monitor(s|ing)?|watch(es|ing)?|poll(s|ing)?|alert(s|ed)?/i,                         weight: 0.5, label: 'monitoring',               tip: 'Add monitoring or alerting to show your agent stays active.' },
];

const TECH_SIGNALS: Array<{ pattern: RegExp; points: number; label: string; tip: string }> = [
  { pattern: /installation|setup|getting.started|how\s+to\s+run|requirements|prerequisites/i, points: 1.0, label: 'setup instructions',    tip: 'Add a "Getting Started" section with setup instructions.' },
  { pattern: /docker|containeriz|deploy|hosted|live\s+at|running\s+at/i,                      points: 1.5, label: 'deployed / containerized', tip: 'Show how the agent is deployed or containerized.' },
  { pattern: /test(s|ing|ed)?|jest|vitest|mocha|spec\b/i,                                     points: 0.5, label: 'tests',                  tip: 'Add unit or integration tests.' },
  { pattern: /error.handl|retry|fallback|timeout|graceful/i,                                  points: 0.5, label: 'error handling',         tip: 'Document your error handling and retry strategies.' },
  { pattern: /architecture|diagram|flow|sequence|how.it.works/i,                              points: 0.5, label: 'architecture docs',      tip: 'Add an architecture diagram or "How it works" section.' },
];

const SPONSOR_TOOLS = [
  { pattern: /nimble/i,      label: 'Nimble' },
  { pattern: /clickhouse/i,  label: 'ClickHouse' },
  { pattern: /senso/i,       label: 'Senso' },
  { pattern: /datadog/i,     label: 'Datadog' },
  { pattern: /coinbase|cdp/i, label: 'Coinbase CDP' },
  { pattern: /x402/i,        label: 'x402' },
  { pattern: /mpp|multi.party.pay/i, label: 'MPP' },
  { pattern: /agentic\.market/i, label: 'agentic.market' },
];

// ── Scoring helpers ───────────────────────────────────────────────────────────

function scoreReadmeAutonomy(text: string): { score: number; hits: string[]; misses: Array<{ label: string; tip: string }> } {
  const hits: string[] = [];
  const misses: Array<{ label: string; tip: string }> = [];
  let total = 0;
  const maxPossible = AUTONOMY_SIGNALS.reduce((s, x) => s + x.weight, 0);

  for (const signal of AUTONOMY_SIGNALS) {
    if (signal.pattern.test(text)) {
      hits.push(signal.label);
      total += signal.weight;
    } else {
      misses.push({ label: signal.label, tip: signal.tip });
    }
  }

  const normalized = 1 + Math.min(4, (total / maxPossible) * 4);
  const score = Math.round(normalized * 2) / 2;
  return { score, hits, misses };
}

function scoreReadmeTech(text: string): { score: number; hits: string[]; misses: Array<{ label: string; tip: string }> } {
  const hits: string[] = [];
  const misses: Array<{ label: string; tip: string }> = [];
  let total = 0;
  const maxPossible = TECH_SIGNALS.reduce((s, x) => s + x.points, 0);

  for (const signal of TECH_SIGNALS) {
    if (signal.pattern.test(text)) {
      hits.push(signal.label);
      total += signal.points;
    } else {
      misses.push({ label: signal.label, tip: signal.tip });
    }
  }

  const normalized = 1 + Math.min(4, (total / maxPossible) * 4);
  const score = Math.round(normalized * 2) / 2;
  return { score, hits, misses };
}

function scoreToolUse(text: string): { score: number; found: string[]; missing: string[] } {
  const found = SPONSOR_TOOLS.filter((t) => t.pattern.test(text)).map((t) => t.label);
  const missing = SPONSOR_TOOLS.filter((t) => !t.pattern.test(text)).map((t) => t.label);

  // Updated May 23, 2026: 2+ tools = full marks (devpost rule change)
  let score: number;
  if (found.length >= 2) score = 5;
  else if (found.length === 1) score = 2.5;
  else score = 1;

  return { score, found, missing };
}

function computeTotal(autonomy: number, techImpl: number, toolUse: number): number {
  // Idea (3) and Demo (3) are mocked — same as judgeAgent
  const raw = (autonomy + 3 + techImpl + toolUse + 3) / 5;
  return Math.round(((raw - 1) / 4) * 100);
}

// ── Public API ────────────────────────────────────────────────────────────────

export type ReviewResult = {
  go: boolean;
  estimatedScore: number;
  autonomyScore: number;
  techScore: number;
  toolUseScore: number;
  autonomyHits: string[];
  techHits: string[];
  sponsorToolsFound: string[];
  feedback: string; // Discord-formatted message
};

// Derive a project name from the GitHub URL for the web search query
function repoName(githubUrl: string): string {
  const match = githubUrl.match(/github\.com\/[^/]+\/([^/]+)/i);
  return match ? match[1].replace(/[-_]/g, ' ') : 'hackathon project';
}

export async function reviewRepo(githubUrl: string): Promise<ReviewResult> {
  // Fetch README + run Nimble web search concurrently
  const [readmeText, webResults] = await Promise.all([
    fetchReadme(githubUrl),
    nimbleSearch(`${repoName(githubUrl)} agentic agent autonomous hackathon`, 5),
  ]);

  if (!readmeText) {
    return {
      go: false,
      estimatedScore: 0,
      autonomyScore: 1,
      techScore: 1,
      toolUseScore: 1,
      autonomyHits: [],
      techHits: [],
      sponsorToolsFound: [],
      feedback:
        `❌ **Couldn't read your repo at \`${githubUrl}\`.**\n\n` +
        `Make sure your repo is **public** and has a \`README.md\` at the root.`,
    };
  }

  // Combine README + Nimble web snippets for richer signal coverage
  const webSnippets = webResults.map((r: SearchResult) => r.snippet).join('\n');
  const combined    = `${readmeText}\n${webSnippets}`;

  const autonomy = scoreReadmeAutonomy(combined);
  const tech     = scoreReadmeTech(readmeText);     // tech scored from README only
  const toolUse  = scoreToolUse(combined);

  const estimated = computeTotal(autonomy.score, tech.score, toolUse.score);
  const go        = estimated >= GO_THRESHOLD;

  const lines: string[] = [];

  lines.push(`## ${go ? '✅ Ready to submit to DevPost' : '🔧 Needs more work — here\'s why'}`);
  lines.push(`**Estimated preliminary score: ${estimated}/100** *(Idea + Presentation scored by humans at 5 PM)*`);

  // Surface what Nimble found on the web
  if (webResults.length > 0) {
    const titles = webResults.slice(0, 3).map((r: SearchResult) => `• [${r.title}](${r.url})`).join('\n');
    lines.push(`\n🌐 **Nimble web search found ${webResults.length} result(s) for your project:**\n${titles}`);
  } else {
    lines.push(`\n🌐 *Nimble web search found no external results yet — your project may not be indexed publicly.*`);
  }

  // Autonomy
  lines.push(`\n### Autonomy (auto-scored: ${autonomy.score.toFixed(1)}/5)`);
  if (autonomy.hits.length) {
    lines.push(`✅ Signals found: ${autonomy.hits.join(', ')}`);
  }
  if (autonomy.misses.length > 0 && autonomy.score < 4) {
    lines.push(`Missing signals — add these to your README:`);
    autonomy.misses.slice(0, 3).forEach((m) => lines.push(`  • **${m.label}**: ${m.tip}`));
  }

  // Technical Implementation
  lines.push(`\n### Technical Implementation (auto-scored: ${tech.score.toFixed(1)}/5)`);
  if (tech.hits.length) {
    lines.push(`✅ Found: ${tech.hits.join(', ')}`);
  }
  if (tech.misses.length > 0 && tech.score < 4) {
    lines.push(`Add these to improve your tech score:`);
    tech.misses.slice(0, 3).forEach((m) => lines.push(`  • **${m.label}**: ${m.tip}`));
  }

  // Tool Use
  lines.push(`\n### Tool Use (auto-scored: ${toolUse.score.toFixed(1)}/5)`);
  if (toolUse.found.length) {
    lines.push(`✅ Sponsor tools mentioned: ${toolUse.found.join(', ')}`);
  }
  if (toolUse.found.length < 2) {
    const needed = 2 - toolUse.found.length;
    lines.push(`⚠️ You need **${needed} more sponsor tool(s)** for full Tool Use marks. (Minimum 2 required — devpost updated today.)`);
    lines.push(`Try: ${toolUse.missing.slice(0, 4).join(', ')}`);
  }

  // Idea & Demo
  lines.push(`\n### Idea & Presentation (not auto-scored)`);
  lines.push(`Judged by humans at the **5 PM presentation round**. Show your agent taking *real autonomous action* end-to-end in your demo.`);

  // Final CTA
  if (go) {
    lines.push(`\n---\n✅ **Preliminary estimate (${estimated}/100) clears the shortlist threshold.** Submit on DevPost and use \`/submit\` here before **4:30 PM ET**!`);
  } else {
    const gap = GO_THRESHOLD - estimated;
    lines.push(`\n---\n🔧 **~${gap} points below the shortlist threshold.** Address the items above, then run \`/review\` again.`);
  }

  return {
    go,
    estimatedScore: estimated,
    autonomyScore: autonomy.score,
    techScore: tech.score,
    toolUseScore: toolUse.score,
    autonomyHits: autonomy.hits,
    techHits: tech.hits,
    sponsorToolsFound: toolUse.found,
    feedback: lines.join('\n'),
  };
}
