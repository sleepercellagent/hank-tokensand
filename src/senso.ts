/**
 * Senso client for hank-tokensand.
 * Replaces Supabase — submissions are stored as raw markdown documents
 * in the Senso Knowledge Base. Scores are patched back in after judging.
 * After all teams are scored, publishLeaderboard() closes the loop:
 * KB → published content, satisfying the Senso.ai prize requirement.
 *
 * API base: https://apiv2.senso.ai/api/v1
 * Auth:     X-API-Key header
 */

const BASE = 'https://apiv2.senso.ai/api/v1';

function sensoHeaders(): Record<string, string> {
  const key = process.env.SENSO_API_KEY;
  if (!key) throw new Error('SENSO_API_KEY must be set');
  return { 'X-API-Key': key, 'Content-Type': 'application/json' };
}

// ── Shared types (same shape as previous Supabase types) ─────────────────────

export type DemoStatus = 'live' | 'failed' | 'log_only' | 'unchecked';
export type SubmissionStatus = 'pending' | 'verified' | 'rejected';

export type Submission = {
  id: string;               // Senso kb_node_id
  team_name: string;
  team_members: string[] | null;
  discord_user_id: string;
  github_url: string;
  sponsor_tracks: string[] | null;
  demo_endpoint: string | null;
  status: SubmissionStatus;
  github_pitch_md: boolean;
  github_readme: boolean;
  github_sponsor_configs: boolean;
  demo_status: DemoStatus;
  score_arch: number | null;    // Autonomy
  score_fin: number | null;     // Idea
  score_safe: number | null;    // Technical Implementation
  score_ux: number | null;      // Tool Use
  score_exec: number | null;    // Presentation
  total_score: number;
  is_shortlisted: boolean;
  created_at: string;
};

// ── Folder bootstrap (lazy, cached in memory) ─────────────────────────────────

let _submissionsFolderId: string | null = null;
let _auditFolderId: string | null = null;

async function ensureFolders(): Promise<{ submissions: string; audit: string }> {
  if (_submissionsFolderId && _auditFolderId) {
    return { submissions: _submissionsFolderId, audit: _auditFolderId };
  }

  const res = await fetch(`${BASE}/org/kb/my-files`, { headers: sensoHeaders() });
  if (!res.ok) throw new Error(`[senso] could not list KB root: ${res.status}`);
  const data = await res.json() as { nodes: Array<{ kb_node_id: string; name: string }> };
  const existing = new Map(data.nodes.map((n) => [n.name, n.kb_node_id]));

  async function getOrCreate(name: string): Promise<string> {
    if (existing.has(name)) return existing.get(name)!;
    const r = await fetch(`${BASE}/org/kb/folders`, {
      method: 'POST',
      headers: sensoHeaders(),
      body: JSON.stringify({ name }),
    });
    const folder = await r.json() as { kb_node_id: string };
    return folder.kb_node_id;
  }

  _submissionsFolderId = await getOrCreate('hank-submissions');
  _auditFolderId = await getOrCreate('hank-audit');
  return { submissions: _submissionsFolderId, audit: _auditFolderId };
}

// ── Serialization helpers ─────────────────────────────────────────────────────

const JSON_OPEN  = '<!--HANK_JSON';
const JSON_CLOSE = 'HANK_JSON-->';

function serialize(sub: Omit<Submission, 'id'>): string {
  const json = JSON.stringify(sub);
  const tracks = (sub.sponsor_tracks ?? []).join(', ') || 'none';
  const members = (sub.team_members ?? []).join(', ') || 'solo';

  return (
    `# tokens& Submission: ${sub.team_name}\n\n` +
    `${JSON_OPEN}\n${json}\n${JSON_CLOSE}\n\n` +
    `## Details\n` +
    `- **Team:** ${sub.team_name}\n` +
    `- **Members:** ${members}\n` +
    `- **GitHub:** ${sub.github_url}\n` +
    `- **Sponsor Tools:** ${tracks}\n` +
    `- **Demo:** ${sub.demo_endpoint ?? 'none'}\n` +
    `- **Status:** ${sub.status}\n` +
    `- **Demo ping:** ${sub.demo_status}\n\n` +
    `## Scores\n` +
    `| Criterion | Score |\n` +
    `|-----------|-------|\n` +
    `| Autonomy | ${sub.score_arch ?? 'pending'} |\n` +
    `| Idea | ${sub.score_fin ?? 'pending'} |\n` +
    `| Tech Implementation | ${sub.score_safe ?? 'pending'} |\n` +
    `| Tool Use | ${sub.score_ux ?? 'pending'} |\n` +
    `| Presentation | ${sub.score_exec ?? 'pending'} |\n` +
    `| **Total** | **${sub.total_score}/100** |\n` +
    `| Shortlisted | ${sub.is_shortlisted ? '✅' : '—'} |\n`
  );
}

function deserialize(nodeId: string, text: string): Submission | null {
  try {
    const start = text.indexOf(JSON_OPEN);
    const end   = text.indexOf(JSON_CLOSE);
    if (start === -1 || end === -1) return null;
    const raw = text.slice(start + JSON_OPEN.length, end).trim();
    const parsed = JSON.parse(raw) as Omit<Submission, 'id'>;
    return { id: nodeId, ...parsed };
  } catch {
    return null;
  }
}

// ── Core CRUD ─────────────────────────────────────────────────────────────────

export async function createSubmission(
  data: Omit<Submission, 'id' | 'created_at'>,
): Promise<Submission> {
  const { submissions } = await ensureFolders();
  const now = new Date().toISOString();
  const full: Omit<Submission, 'id'> = { ...data, created_at: now };

  const res = await fetch(`${BASE}/org/kb/raw`, {
    method: 'POST',
    headers: sensoHeaders(),
    body: JSON.stringify({
      kb_folder_node_id: submissions,
      title: `tokens& Submission: ${data.team_name}`,
      summary: `${data.team_name} — ${(data.sponsor_tracks ?? []).join(', ')}`,
      text: serialize(full),
    }),
  });

  if (!res.ok) {
    const err = await res.text();
    throw new Error(`[senso] createSubmission failed ${res.status}: ${err}`);
  }

  const created = await res.json() as { id: string; kb_node_id?: string };
  const nodeId = created.kb_node_id ?? created.id;
  return { id: nodeId, ...full };
}

export async function getSubmission(nodeId: string): Promise<Submission | null> {
  const res = await fetch(`${BASE}/org/kb/nodes/${nodeId}/content`, {
    headers: sensoHeaders(),
  });

  if (!res.ok) {
    console.error(`[senso] getSubmission ${nodeId} → ${res.status}`);
    return null;
  }

  const data = await res.json() as { text?: string; raw_text?: string; content?: string };
  const text = data.text ?? data.raw_text ?? data.content ?? '';
  return deserialize(nodeId, text);
}

export async function updateSubmission(
  nodeId: string,
  updates: Partial<Omit<Submission, 'id' | 'created_at'>>,
): Promise<void> {
  // Fetch current, merge, write back
  const current = await getSubmission(nodeId);
  if (!current) {
    console.error(`[senso] updateSubmission: node ${nodeId} not found`);
    return;
  }

  const merged: Omit<Submission, 'id'> = { ...current, ...updates };

  const res = await fetch(`${BASE}/org/kb/nodes/${nodeId}/raw`, {
    method: 'PATCH',
    headers: sensoHeaders(),
    body: JSON.stringify({
      title: `tokens& Submission: ${merged.team_name}`,
      text: serialize(merged),
    }),
  });

  if (!res.ok) {
    const err = await res.text();
    console.error(`[senso] updateSubmission ${nodeId} failed ${res.status}: ${err}`);
  }
}

// ── Audit log ─────────────────────────────────────────────────────────────────

export async function auditLog(params: {
  action: string;
  actorId: string;
  detail?: string;
  submissionId?: string;
}): Promise<void> {
  try {
    const { audit } = await ensureFolders();
    const ts = new Date().toISOString();
    const text =
      `# Audit: ${params.action}\n\n` +
      `- **Time:** ${ts}\n` +
      `- **Actor:** ${params.actorId}\n` +
      `- **Action:** ${params.action}\n` +
      `- **Submission:** ${params.submissionId ?? '—'}\n` +
      `- **Detail:** ${params.detail ?? '—'}\n`;

    await fetch(`${BASE}/org/kb/raw`, {
      method: 'POST',
      headers: sensoHeaders(),
      body: JSON.stringify({
        kb_folder_node_id: audit,
        title: `[${ts}] ${params.action} by ${params.actorId}`,
        text,
      }),
    });
  } catch (e) {
    // Audit failure must never block the main flow
    console.error('[senso] auditLog failed', e);
  }
}

// ── Leaderboard publish (satisfies Senso prize: KB → published content) ───────

export async function publishLeaderboard(submissions: Submission[]): Promise<void> {
  const sorted = [...submissions]
    .filter((s) => s.total_score > 0)
    .sort((a, b) => b.total_score - a.total_score);

  const rows = sorted
    .map((s, i) => {
      const tracks = (s.sponsor_tracks ?? []).join(', ');
      const flag = s.is_shortlisted ? ' 🏆' : '';
      return `| ${i + 1} | **${s.team_name}**${flag} | ${s.total_score}/100 | ${tracks} | [Repo](${s.github_url}) |`;
    })
    .join('\n');

  const markdown =
    `# tokens& Agentic Engineering Hack — Results\n\n` +
    `*Published by Hackathon Hank · ${new Date().toISOString()}*\n\n` +
    `## Leaderboard\n\n` +
    `| Rank | Team | Score | Sponsor Tools | GitHub |\n` +
    `|------|------|-------|--------------|--------|\n` +
    `${rows}\n\n` +
    `## Judging Criteria\n` +
    `Each criterion weighted **20%**: Autonomy · Idea · Technical Implementation · Tool Use · Presentation\n\n` +
    `*Scores verified by Hackathon Hank · Powered by Senso.ai*\n`;

  const { submissions: folderId } = await ensureFolders();

  await fetch(`${BASE}/org/kb/raw`, {
    method: 'POST',
    headers: sensoHeaders(),
    body: JSON.stringify({
      kb_folder_node_id: folderId,
      title: 'tokens& Agentic Engineering Hack — Final Results',
      summary: 'Final leaderboard and scores for the tokens& hackathon',
      text: markdown,
    }),
  });

  console.log('[senso] leaderboard published to KB');
}
