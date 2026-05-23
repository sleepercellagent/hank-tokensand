/**
 * Smoke test — verifies core agent logic without a live Discord session.
 * Run: npx ts-node src/verify.ts
 */
import 'dotenv/config';
import { matchFaq } from './faq';
import { handleMention } from './commsAgent';
import { checkRateLimit } from './guardian';
import { supabase } from './supabase';

let passed = 0;
let failed = 0;

function assert(label: string, condition: boolean) {
  if (condition) {
    console.log(`  ✓ ${label}`);
    passed++;
  } else {
    console.error(`  ✗ ${label}`);
    failed++;
  }
}

console.log('\n── FAQ Matcher ──────────────────────────────');
assert('matches "submit"', matchFaq('how do I submit my project') !== null);
assert('matches "repo"', matchFaq('what files does my repo need') !== null);
assert('matches "score"', matchFaq('how is scoring done') !== null);
assert('matches "deadline"', matchFaq('what is the deadline') !== null);
assert('no match on gibberish', matchFaq('asdfghjkl qwerty') === null);

console.log('\n── Comms Agent ──────────────────────────────');
const mockMessage = (content: string) =>
  ({ content, author: { bot: false }, mentions: { has: () => true } } as any);

assert('answers FAQ question', handleMention(mockMessage('@Hank how do I submit')).type === 'answered');
assert('escalates payout question', handleMention(mockMessage('@Hank payout info')).type === 'escalate');
assert('fallback on unknown', handleMention(mockMessage('<@123456> zzzzquux nope nada')).type === 'fallback');

console.log('\n── Guardian Rate Limiter ────────────────────');
const testUserId = 'verify-test-user-999';
const v1 = checkRateLimit(testUserId);
const v2 = checkRateLimit(testUserId);
assert('first request allowed', v1.allow === true);
assert('immediate second request rate-limited', v2.allow === false);

console.log('\n── Supabase Connection ──────────────────────');
(async () => {
  try {
    const { error } = await supabase.from('submissions').select('id').limit(1);
    if (error?.message?.includes('schema cache') || error?.message?.includes('does not exist')) {
      console.warn('  ⚠ submissions table not found — run schema.sql in the Supabase SQL Editor first');
      console.warn('    (https://supabase.com/dashboard/project/roekejatxcvscwnzmslt/sql)');
    } else {
      assert('Supabase reachable', !error);
      if (error) console.error('   ', error.message);
    }
  } catch (e) {
    assert('Supabase reachable', false);
    console.error('   ', e);
  }

  console.log(`\n── Result: ${passed} passed, ${failed} failed ─────────`);
  if (failed > 0) process.exit(1);
})();
