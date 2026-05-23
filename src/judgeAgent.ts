import { Client } from 'discord.js';
import { getSubmission, updateSubmission, publishLeaderboard, Submission } from './senso';
import { chUpdateScore } from './clickhouse';
import { nimbleResearchProject } from './nimble';
import { HANK_VOICE } from './hank';
import { audit } from './guardian';

// tokens& Agentic Engineering Hack — rubric weights (all equal, 20% each)
// Senso KB column mapping:
//   score_arch  → Autonomy              (Nimble-researched from README)
//   score_fin   → Idea                  (mocked at 3; human-judged at 5 PM)
//   score_safe  → Technical Impl        (auto-scored from repo signals)
//   score_ux    → Tool Use              (auto-scored from sponsor_tracks count)
//   score_exec  → Presentation          (mocked at 3; human-judged at 5 PM)
const WEIGHTS = {
  autonomy: 0.20,
  idea:     0.20,
  tech:     0.20,
  toolUse:  0.20,
  demo:     0.20,
};

const SHORTLIST_THRESHOLD = 75; // out of 100

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/**
 * Auto-scores Technical Implementation (0–5) from intake repo signals.
 */
function autoScoreTech(submission: Submission): number {
  let score = 0;
  if (submission.github_readme)           score += 2.0;
  if (submission.demo_status === 'live')  score += 2.0;
  if (submission.github_pitch_md)         score += 0.5;
  if (submission.github_sponsor_configs)  score += 0.5;
  return Math.min(5, score);
}

/**
 * Auto-scores Tool Use (0–5) from sponsor_tracks count.
 * Rubric updated: 2+ tools = full marks (devpost updated May 23, 2026).
 */
function autoScoreToolUse(submission: Submission): number {
  const count = submission.sponsor_tracks?.length ?? 0;
  if (count >= 2) return 5;
  if (count === 1) return 2.5;
  return 1;
}

function computeTotal(
  autonomy: number,
  idea: number,
  tech: number,
  toolUse: number,
  demo: number,
): number {
  const raw =
    autonomy * WEIGHTS.autonomy +
    idea     * WEIGHTS.idea     +
    tech     * WEIGHTS.tech     +
    toolUse  * WEIGHTS.toolUse  +
    demo     * WEIGHTS.demo;
  return Math.round(((raw - 1) / 4) * 100);
}

export async function judge(
  client: Client,
  submissionId: string,
  discordUserId: string,
): Promise<void> {
  await sleep(3000);

  const s = await getSubmission(submissionId);

  if (!s || s.status !== 'verified') {
    console.error('[judge] could not fetch submission or not verified', submissionId);
    return;
  }

  // Auto-scored from repo signals
  const scoreTech    = autoScoreTech(s);
  const scoreToolUse = autoScoreToolUse(s);

  // Nimble researches the GitHub repo + web to auto-score Autonomy
  let scoreAutonomy = 3; // fallback if Nimble unavailable
  let autonomyReason = 'Nimble unavailable — defaulted to 3';

  if (process.env.NIMBLE_API_KEY) {
    try {
      const research = await nimbleResearchProject(s.github_url, s.team_name);
      scoreAutonomy  = research.autonomyScore;
      autonomyReason = research.autonomyReason;
      console.log(`[judge] Nimble autonomy score for ${s.team_name}: ${scoreAutonomy} — ${autonomyReason}`);
    } catch (e) {
      console.error('[judge] Nimble research failed, using fallback score', e);
    }
  }

  // Mocked at 3 — replaced by human judges at 5 PM presentation round
  const scoreIdea = 3;
  const scoreDemo = 3;

  const total = computeTotal(scoreAutonomy, scoreIdea, scoreTech, scoreToolUse, scoreDemo);
  const shortlisted = total >= SHORTLIST_THRESHOLD;

  await updateSubmission(submissionId, {
    score_arch:     scoreAutonomy,
    score_fin:      scoreIdea,
    score_safe:     scoreTech,
    score_ux:       scoreToolUse,
    score_exec:     scoreDemo,
    total_score:    total,
    is_shortlisted: shortlisted,
  });

  await audit({
    action: 'judge_scored',
    actorId: discordUserId,
    submissionId,
    detail: `score=${total} shortlisted=${shortlisted} autonomy=${scoreAutonomy} toolUse=${scoreToolUse} tech=${scoreTech} nimble="${autonomyReason}"`,
  });

  // Push updated scores to ClickHouse (analytics layer)
  const updatedSubmission = await getSubmission(submissionId);
  if (updatedSubmission) {
    chUpdateScore(updatedSubmission).catch((e) =>
      console.error('[clickhouse] score update failed', e),
    );
    // Publish leaderboard to Senso KB (satisfies Senso prize requirement)
    publishLeaderboard([updatedSubmission]).catch((e) =>
      console.error('[judge] leaderboard publish failed', e),
    );
  }

  try {
    const user = await client.users.fetch(discordUserId);
    await user.send(HANK_VOICE.judgeResult(s.team_name, total, scoreTech, scoreToolUse, shortlisted));
  } catch (e) {
    console.error('[judge] DM failed', discordUserId, e);
  }
}
