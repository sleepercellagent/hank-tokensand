-- Run this in Supabase SQL Editor before starting Hank.
-- Safe to re-run: CREATE TABLE IF NOT EXISTS + idempotent column additions.

CREATE TABLE IF NOT EXISTS submissions (
  id                      UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  team_name               TEXT NOT NULL,
  team_members            TEXT[],                          -- Discord handles / emails
  discord_user_id         TEXT NOT NULL,
  github_url              TEXT NOT NULL,
  sponsor_tracks          TEXT[],
  demo_endpoint           TEXT,

  -- Intake validation flags
  status                  TEXT DEFAULT 'pending',          -- pending | verified | rejected
  github_pitch_md         BOOLEAN DEFAULT false,
  github_readme           BOOLEAN DEFAULT false,
  github_sponsor_configs  BOOLEAN DEFAULT false,
  demo_status             TEXT DEFAULT 'unchecked',        -- live | failed | log_only | unchecked

  -- Judge scores (1–5 scale per rubric)
  -- Human-entered post-demo; auto-seeded from intake signals where possible
  score_arch              NUMERIC(3,1),                    -- ARCH_01  weight 0.30
  score_fin               NUMERIC(3,1),                    -- FIN_02   weight 0.25
  score_safe              NUMERIC(3,1),                    -- SAFE_03  weight 0.20
  score_ux                NUMERIC(3,1),                    -- UX_04    weight 0.15
  score_exec              NUMERIC(3,1),                    -- EXEC_05  weight 0.10

  total_score             NUMERIC(5,2) DEFAULT 0,
  is_shortlisted          BOOLEAN DEFAULT false,

  created_at              TIMESTAMPTZ DEFAULT NOW()
);

-- Index for leaderboard / Judge Agent queries
CREATE INDEX IF NOT EXISTS idx_submissions_total_score ON submissions (total_score DESC);
CREATE INDEX IF NOT EXISTS idx_submissions_status      ON submissions (status);

-- Append-only audit log (Guardian writes here for every outbound action)
CREATE TABLE IF NOT EXISTS audit_log (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  action        TEXT NOT NULL,
  actor_id      TEXT NOT NULL,          -- Discord user ID
  detail        TEXT,
  submission_id UUID REFERENCES submissions(id) ON DELETE SET NULL,
  created_at    TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_audit_log_actor  ON audit_log (actor_id);
CREATE INDEX IF NOT EXISTS idx_audit_log_action ON audit_log (action);
