import { createSubmission, Submission, DemoStatus } from './senso';
import { chInsertSubmission } from './clickhouse';
import { checkRepo } from './githubTool';

export type IntakeInput = {
  discordUserId: string;
  teamName: string;
  teamMembers: string[];
  githubUrl: string;
  sponsorTracks: string[];
  demoEndpoint: string;
};

export type IntakeResult =
  | { ok: true; submission: Submission }
  | { ok: false; reason: 'repo_private' | 'repo_missing_files' | 'demo_unreachable' | 'db_error'; detail?: string };

async function pingDemo(url: string, timeoutMs = 8000): Promise<DemoStatus> {
  if (!url) return 'unchecked';
  try {
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), timeoutMs);
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ping: 'hackathon_hank' }),
      signal: ctrl.signal,
    });
    clearTimeout(t);
    return res.status === 200 ? 'live' : 'failed';
  } catch {
    return 'failed';
  }
}

export async function intake(input: IntakeInput): Promise<IntakeResult> {
  // Step 1: GitHub repo sanity check
  const repoCheck = await checkRepo(input.githubUrl);

  if (!repoCheck.isPublic) {
    return { ok: false, reason: 'repo_private', detail: input.githubUrl };
  }

  if (!repoCheck.ok) {
    return {
      ok: false,
      reason: 'repo_missing_files',
      detail: `Missing: ${repoCheck.missingFiles.join(', ')}`,
    };
  }

  // Step 2: Demo verification
  const demoStatus = await pingDemo(input.demoEndpoint);

  // Step 3: Ingest submission into Senso Knowledge Base
  try {
    const submission = await createSubmission({
      team_name: input.teamName,
      team_members: input.teamMembers,
      discord_user_id: input.discordUserId,
      github_url: input.githubUrl,
      sponsor_tracks: input.sponsorTracks,
      demo_endpoint: input.demoEndpoint || null,
      status: 'verified',
      github_pitch_md: repoCheck.hasPitchMd,
      github_readme: repoCheck.hasReadme,
      github_sponsor_configs: repoCheck.hasSponsorConfigs,
      demo_status: demoStatus,
      score_arch: null,
      score_fin: null,
      score_safe: null,
      score_ux: null,
      score_exec: null,
      total_score: 0,
      is_shortlisted: false,
    });
    // Fire-and-forget to ClickHouse — analytics layer, never blocks intake
    chInsertSubmission(submission).catch((e) =>
      console.error('[clickhouse] insert failed', e),
    );
    return { ok: true, submission };
  } catch (e) {
    return { ok: false, reason: 'db_error', detail: (e as Error).message };
  }
}
