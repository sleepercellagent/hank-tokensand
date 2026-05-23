import { auditLog } from './senso';

export type GuardianVerdict =
  | { allow: true }
  | { allow: false; reason: 'rate_limited' | 'escalated' };

// In-memory rate limiter — loses state on restart.
// Tech debt: migrate to Redis for persistence.
const cooldowns = new Map<string, number>();
const COOLDOWN_MS = 10_000;

export function checkRateLimit(userId: string): GuardianVerdict {
  const last = cooldowns.get(userId) ?? 0;
  const now = Date.now();
  if (now - last < COOLDOWN_MS) {
    return { allow: false, reason: 'rate_limited' };
  }
  cooldowns.set(userId, now);
  return { allow: true };
}

export type AuditAction =
  | 'mention_reply'
  | 'intake_verified'
  | 'intake_rejected'
  | 'judge_scored'
  | 'review_requested'
  | 'review_completed'
  | 'escalated'
  | 'rate_limited';

export async function audit(params: {
  action: AuditAction;
  actorId: string;
  detail?: string;
  submissionId?: string;
}): Promise<void> {
  // Delegates to Senso KB audit folder — fire-and-forget, never blocks main flow
  await auditLog({
    action: params.action,
    actorId: params.actorId,
    detail: params.detail,
    submissionId: params.submissionId,
  });
}
