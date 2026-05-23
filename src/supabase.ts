import { createClient } from '@supabase/supabase-js';
import ws from 'ws';

const url = process.env.SUPABASE_URL;
const key = process.env.SUPABASE_ANON_KEY;

if (!url || !key) {
  throw new Error('SUPABASE_URL and SUPABASE_ANON_KEY must be set');
}

export const supabase = createClient(url, key, {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  realtime: { transport: ws as any },
});

export type DemoStatus = 'live' | 'failed' | 'log_only' | 'unchecked';
export type SubmissionStatus = 'pending' | 'verified' | 'rejected';

export type Submission = {
  id: string;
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

  score_arch: number | null;
  score_fin: number | null;
  score_safe: number | null;
  score_ux: number | null;
  score_exec: number | null;

  total_score: number;
  is_shortlisted: boolean;
  created_at: string;
};
