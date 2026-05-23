/**
 * ClickHouse client for hank-tokensand.
 *
 * Stores structured submission analytics and an append-only event log.
 * Runs against OSS ClickHouse in Docker (clickhouse-hank container).
 *
 * Tables (database: hank)
 *   submissions  — one row per team, updated via ReplacingMergeTree when scored
 *   events       — append-only audit/event log for time-series queries
 *
 * Connection env vars:
 *   CLICKHOUSE_URL      default: http://localhost:8123
 *   CLICKHOUSE_USER     default: hank
 *   CLICKHOUSE_PASSWORD default: hankpass
 *   CLICKHOUSE_DB       default: hank
 */

import { createClient } from '@clickhouse/client';
import type { Submission } from './senso';

function makeClient() {
  return createClient({
    url:      process.env.CLICKHOUSE_URL      ?? 'http://localhost:8123',
    username: process.env.CLICKHOUSE_USER     ?? 'hank',
    password: process.env.CLICKHOUSE_PASSWORD ?? 'hankpass',
    database: process.env.CLICKHOUSE_DB       ?? 'hank',
  });
}

// ── Submissions ───────────────────────────────────────────────────────────────

export async function chInsertSubmission(sub: Submission): Promise<void> {
  const client = makeClient();
  try {
    await client.insert({
      table: 'submissions',
      values: [{
        id:                 sub.id,
        team_name:          sub.team_name,
        discord_user_id:    sub.discord_user_id,
        github_url:         sub.github_url,
        sponsor_tracks:     sub.sponsor_tracks ?? [],
        demo_status:        sub.demo_status,
        score_autonomy:     sub.score_arch      ?? 0,
        score_idea:         sub.score_fin       ?? 0,
        score_tech:         sub.score_safe      ?? 0,
        score_tool_use:     sub.score_ux        ?? 0,
        score_presentation: sub.score_exec      ?? 0,
        total_score:        sub.total_score,
        is_shortlisted:     sub.is_shortlisted,
      }],
      format: 'JSONEachRow',
    });
  } finally {
    await client.close();
  }
}

// Re-insert with updated scores — ReplacingMergeTree deduplicates by id,
// keeping the row with the latest submitted_at.
export async function chUpdateScore(sub: Submission): Promise<void> {
  await chInsertSubmission(sub);
}

// ── Events (audit log) ────────────────────────────────────────────────────────

export async function chLogEvent(params: {
  action: string;
  actorId: string;
  submissionId?: string;
  detail?: string;
}): Promise<void> {
  const client = makeClient();
  try {
    await client.insert({
      table: 'events',
      values: [{
        action:        params.action,
        actor_id:      params.actorId,
        submission_id: params.submissionId ?? '',
        detail:        params.detail       ?? '',
      }],
      format: 'JSONEachRow',
    });
  } catch (e) {
    // Event log failures must never block main flow
    console.error('[clickhouse] logEvent failed', e);
  } finally {
    await client.close();
  }
}

// ── Leaderboard query ─────────────────────────────────────────────────────────

export type LeaderboardRow = {
  rank: number;
  team_name: string;
  total_score: number;
  sponsor_tracks: string[];
  is_shortlisted: boolean;
  submitted_at: string;
};

export async function chLeaderboard(limit = 20): Promise<LeaderboardRow[]> {
  const client = makeClient();
  try {
    const result = await client.query({
      query: `
        SELECT
          row_number() OVER (ORDER BY total_score DESC) AS rank,
          team_name,
          total_score,
          sponsor_tracks,
          is_shortlisted,
          submitted_at
        FROM submissions
        FINAL
        WHERE total_score > 0
        ORDER BY total_score DESC
        LIMIT {limit: UInt8}
      `,
      query_params: { limit },
      format: 'JSONEachRow',
    });
    return await result.json<LeaderboardRow>();
  } finally {
    await client.close();
  }
}

// ── Sponsor track analytics ───────────────────────────────────────────────────

export type SponsorStat = { sponsor: string; usage_count: number };

export async function chSponsorStats(): Promise<SponsorStat[]> {
  const client = makeClient();
  try {
    const result = await client.query({
      query: `
        SELECT
          arrayJoin(sponsor_tracks) AS sponsor,
          count() AS usage_count
        FROM submissions FINAL
        GROUP BY sponsor
        ORDER BY usage_count DESC
      `,
      format: 'JSONEachRow',
    });
    return await result.json<SponsorStat>();
  } finally {
    await client.close();
  }
}
