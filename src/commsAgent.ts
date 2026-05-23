import { Message, TextChannel } from 'discord.js';
import { matchFaq } from './faq';
import { detectMentorTopic, getMentorAnswer, detectSelfExplainTopic, getSelfExplainAnswer } from './mentorAgent';

export type CommsResult =
  | { type: 'answered'; answer: string }
  | { type: 'review'; githubUrls: string[] }
  | { type: 'review_lookup' }   // has review intent + "that/this link" but no URL in message
  | { type: 'review_prompt' }
  | { type: 'escalate'; reason: string }
  | { type: 'fallback' };

const ESCALATION_KEYWORDS = ['payout', 'treasury', 'legal', 'refund', 'ban', 'disqualify', 'appeal'];

// Keywords that signal the user wants their repo reviewed
const REVIEW_KEYWORDS = [
  'review', 'check my', 'look at my', 'evaluate', 'feedback on',
  'ready to submit', 'good enough', 'should i submit', 'judge my',
  'score my', 'assess', 'critique', 'go/no-go', 'go no go',
];

// Phrases meaning "the URL I just posted / referenced"
const REFERENCE_PHRASES = ['that link', 'this link', 'that repo', 'this repo', 'that url', 'the link', 'the repo', 'that one', 'it'];

// Extract all GitHub repo URLs from free text
export function extractGithubUrls(text: string): string[] {
  const matches = text.match(/https?:\/\/github\.com\/[^\s<>,"']+/gi) ?? [];
  return matches.map((u) => u.replace(/[.,!?)]+$/, ''));
}

// Keep single-URL helper for backward compat
export function extractGithubUrl(text: string): string | null {
  const all = extractGithubUrls(text);
  return all.length > 0 ? all[0] : null;
}

// Look back through recent channel messages and collect all GitHub URLs
export async function findRecentGithubUrls(message: Message): Promise<string[]> {
  try {
    if (!message.channel.isTextBased()) return [];
    const history = await (message.channel as TextChannel).messages.fetch({ limit: 15, before: message.id });
    const found: string[] = [];
    for (const [, msg] of history) {
      const urls = extractGithubUrls(msg.content);
      found.push(...urls);
      if (found.length > 0) break; // stop at the first message that has URLs
    }
    return found;
  } catch {
    return [];
  }
}

export function handleMention(message: Message): CommsResult {
  const text = message.content;

  // Strip the bot mention tag before matching
  const clean = text.replace(/<@[!&]?\d+>/g, '').trim();
  const lower = clean.toLowerCase();

  // Escalate sensitive topics to humans
  const escalationHit = ESCALATION_KEYWORDS.find((kw) => lower.includes(kw));
  if (escalationHit) {
    return { type: 'escalate', reason: escalationHit };
  }

  // If the message contains any GitHub URLs → always treat as review request
  const inlineUrls = extractGithubUrls(clean);
  if (inlineUrls.length > 0) {
    return { type: 'review', githubUrls: inlineUrls };
  }

  // Review keywords present — check for URL reference or prompt
  const isReviewRequest = REVIEW_KEYWORDS.some((kw) => lower.includes(kw));
  if (isReviewRequest) {
    // "review that link / that repo / it" → look back in channel history
    const hasReference = REFERENCE_PHRASES.some((p) => lower.includes(p));
    if (hasReference) {
      return { type: 'review_lookup' };
    }
    // Generic review ask with no URL and no reference — prompt for URL
    return { type: 'review_prompt' };
  }

  // Self-explain — "how do YOU use Nimble/ClickHouse/Senso?" → Hank's own architecture
  // Checked before general mentor so it doesn't fall through to the participant guide
  const selfTopic = detectSelfExplainTopic(clean);
  if (selfTopic) {
    return { type: 'answered', answer: getSelfExplainAnswer(selfTopic) };
  }

  // Mentor — "how do I use X?" → participant integration guide
  const mentorTopic = detectMentorTopic(clean);
  if (mentorTopic) {
    return { type: 'answered', answer: getMentorAnswer(mentorTopic) };
  }

  // FAQ fallback
  const match = matchFaq(clean);
  if (match) {
    return { type: 'answered', answer: match.answer };
  }

  return { type: 'fallback' };
}

export function buildEscalationMessage(reason: string): string {
  return (
    `Hackathon Hank here. Your question about **${reason}** needs a human organizer — I've flagged it. ` +
    `Someone from the tokens& team will follow up. In the meantime, use \`/submit\` for project submissions.`
  );
}

export function buildFallbackMessage(): string {
  return (
    `Hackathon Hank here! I didn't catch that one. Here's what I can help with:\n\n` +
    `- \`/submit\` — Submit your hackathon project\n` +
    `- Today's schedule & deadlines\n` +
    `- Rules & eligibility\n` +
    `- Judging rubric & scoring criteria\n` +
    `- Sponsor tracks & prizes (Nimble, ClickHouse, Senso.ai)\n` +
    `- What to build & payment rails\n\n` +
    `Try asking me something like *"what's the deadline?"* or *"how is judging scored?"*`
  );
}
