/**
 * Mentor Agent — answers sponsor tool integration questions.
 *
 * Two answer modes:
 *   1. SELF-EXPLAIN  — "how do YOU use Nimble?" → describes Hank's own architecture
 *   2. PARTICIPANT   — "how do I use Nimble?"   → code-level integration guide for builders
 */

// ── Topic types ───────────────────────────────────────────────────────────────

export type MentorTopic = 'nimble' | 'clickhouse' | 'senso' | 'tools' | null;
export type SelfExplainTopic = 'hank_nimble' | 'hank_clickhouse' | 'hank_senso' | 'hank_stack' | null;

// ── Keyword banks ─────────────────────────────────────────────────────────────

// Phrases that mean "tell me about Hank's own integration"
const SELF_EXPLAIN_PREFIXES = [
  'how do you use', 'how are you using', 'how does hank use', 'how is hank using',
  'explain your', 'how are you integrated', 'your integration', 'how hank uses',
  'how does the bot use', 'how do you integrate', 'how does your', 'walk me through your',
  'tell me how you use', 'describe your', 'how you use',
];

const NIMBLE_KEYWORDS      = ['nimble', 'nimbleway', 'nimble api', 'nimble search', 'nimble extract', 'web scrape', 'web search', 'scraping', 'extract url', 'crawl'];
const CLICKHOUSE_KEYWORDS  = ['clickhouse', 'click house', '@clickhouse/client', 'clickhouse client', 'analytics', 'database', 'sql', 'insert row', 'query data'];
const SENSO_KEYWORDS       = ['senso', 'senso.ai', 'knowledge base', 'kb', 'cited.md', 'content generation', 'senso api', 'kb_node'];
const TOOLS_KEYWORDS       = ['what tools', 'which tools', 'what are you using', 'your stack', 'your tools', 'hank tools', 'sponsor stack', 'what sponsor', 'you use', 'how are you built', 'how are you integrated', 'your integrations', 'how do you work'];

// ── Detectors ─────────────────────────────────────────────────────────────────

export function detectSelfExplainTopic(text: string): SelfExplainTopic {
  const lower = text.toLowerCase();
  const hasSelfPrefix = SELF_EXPLAIN_PREFIXES.some((p) => lower.includes(p));
  if (!hasSelfPrefix) return null;

  if (NIMBLE_KEYWORDS.some((kw) => lower.includes(kw)))      return 'hank_nimble';
  if (CLICKHOUSE_KEYWORDS.some((kw) => lower.includes(kw)))  return 'hank_clickhouse';
  if (SENSO_KEYWORDS.some((kw) => lower.includes(kw)))       return 'hank_senso';
  // "how are you integrated" / "explain your stack" with no specific tool
  return 'hank_stack';
}

export function detectMentorTopic(text: string): MentorTopic {
  const lower = text.toLowerCase();
  if (TOOLS_KEYWORDS.some((kw) => lower.includes(kw)))       return 'tools';
  if (NIMBLE_KEYWORDS.some((kw) => lower.includes(kw)))      return 'nimble';
  if (CLICKHOUSE_KEYWORDS.some((kw) => lower.includes(kw)))  return 'clickhouse';
  if (SENSO_KEYWORDS.some((kw) => lower.includes(kw)))       return 'senso';
  return null;
}

// ── Self-explain answers (Hank describes its own architecture) ─────────────────

export function getSelfExplainAnswer(topic: SelfExplainTopic): string {
  switch (topic) {
    case 'hank_stack':
      return (
        `Great question — here's how my whole stack fits together.\n\n` +
        `🌐 **Nimble** is how I research projects. Whenever someone asks me to review a GitHub repo, I use Nimble to search the web for context about that project and pull the README. That web data is what I use to score how autonomous and well-integrated the project actually is — I'm not just reading what the team tells me, I'm going out and verifying it.\n\n` +
        `📊 **ClickHouse** is my memory for everything that happens today. Every submission, every score, every event gets written to ClickHouse the moment it happens. It's how I can answer questions like "how many teams have submitted?" or show a live leaderboard without going back to the knowledge base every time.\n\n` +
        `🧠 **Senso** is my source of truth. Every team's submission lives in Senso as a document — readable by humans, not just machines. When scores come in, I update that document. The full audit trail of everything I've done today is also in Senso. If ClickHouse and Senso ever disagree, Senso wins.\n\n` +
        `The short version: Nimble researches, ClickHouse tracks, Senso remembers. Ask me to go deeper on any of them.`
      );

    case 'hank_nimble':
      return (
        `Nimble is my research engine — it's how I go out and actually look things up instead of just taking your word for it.\n\n` +
        `I use it in two moments. The first is when you run \`/review\` or ask me to look at a GitHub repo. I fire off a Nimble web search for your project name alongside fetching your README. That way I'm scoring your Autonomy not just from what's in your README, but from what the open web says about your project too — any blog posts, demos, or public mentions all count toward your score.\n\n` +
        `The second is right after a team submits via \`/submit\`. The judge agent kicks off automatically and uses Nimble to research the repo and generate an Autonomy score between 1 and 5. That score makes up 20% of the preliminary result I DM to the team.\n\n` +
        `The reason I use Nimble specifically is that GitHub pages are JavaScript-rendered, so a plain HTTP fetch gets you nothing useful. Nimble handles that. And the web search gives me signal beyond just the README — which matters a lot for judging Autonomy.`
      );

    case 'hank_clickhouse':
      return (
        `ClickHouse is how I keep track of everything happening at the hackathon in real time.\n\n` +
        `Every time a team submits, I write their submission into ClickHouse immediately. When the judge agent finishes scoring, I write the scores back in. I use a table type called ReplacingMergeTree, which means if I write the same team twice — like after their score updates — ClickHouse automatically keeps only the latest version. No duplicates, no manual cleanup.\n\n` +
        `I also log every significant event — every submission, every review, every rate limit — into a separate events table. That's the time-series layer. If you want to know what happened at 2pm, that's where to look.\n\n` +
        `ClickHouse is fast and lives right next to me in Docker on the same internal network, so queries are essentially instant. The tradeoff is it's the analytics layer, not the source of truth — that's Senso's job. But for anything that needs to be queried quickly, like a live leaderboard, ClickHouse is what I reach for.`
      );

    case 'hank_senso':
      return (
        `Senso is my long-term memory — it's where every submission and every action I take gets permanently recorded.\n\n` +
        `When a team submits their project, I create a document in Senso right away. It's written in plain markdown so any organizer can open it and read it without needing a database client. Buried inside the document is also a structured JSON block with all the submission fields — team name, GitHub URL, scores, sponsor tracks — so I can parse it back programmatically when I need to.\n\n` +
        `After the judge agent runs, I go back and update that same document with the scores. I also maintain a separate audit folder in Senso where every bot action gets its own log entry — intake, judging, reviews, escalations, everything.\n\n` +
        `The reason Senso is the source of truth and not ClickHouse is that Senso is human-readable and persistent by design. If something goes wrong with the analytics layer, I can rebuild from Senso. The other way around doesn't work as well. It's also why Senso made sense for this hackathon specifically — organizers can browse submissions directly in the Senso UI without needing any technical setup.`
      );

    default:
      return '';
  }
}

// ── Participant integration answers (how to use these tools in your project) ──

export function getMentorAnswer(topic: MentorTopic): string {
  switch (topic) {
    case 'tools':
      return (
        `I'm running on three sponsor tools today — here's the quick version.\n\n` +
        `🌐 **Nimble** handles all my web research. When I review a repo I use Nimble to search the web for your project and read your README. That's how I score Autonomy from real signals, not just what you wrote down.\n\n` +
        `📊 **ClickHouse** is my real-time tracker. Every submission and score gets written there instantly, which is how I can show a live leaderboard and answer stats questions without slowing down.\n\n` +
        `🧠 **Senso** is my long-term memory. Every submission document and audit log lives in Senso's knowledge base — human-readable, persistent, and the source of truth if anything needs to be recovered.\n\n` +
        `Want to know how to use any of them in your own project? Just ask — "how do I use Nimble", "help me with ClickHouse", or "how does Senso work" and I'll walk you through it.`
      );

    case 'nimble':
      return (
        `Nimble is a web scraping and search API — the key thing it does is let your agent actually go out and read the internet, not just work with data you've already collected.\n\n` +
        `There are two main things you'd use it for. The first is **web search** — you send a query and get back a list of results with titles, URLs, and snippets. Think of it like programmatic Google. The second is **extraction** — you give it a URL and it returns the full readable text from that page, even if the page is JavaScript-rendered (which most modern sites are).\n\n` +
        `For judges, the combination of search + extract is a strong signal for Autonomy. It shows your agent is grounded in live data from the real world, not hardcoded responses. That's worth real points.\n\n` +
        `To get started you just need your API key set as \`NIMBLE_API_KEY\` and hit \`https://sdk.nimbleway.com/v1/search\` or \`/extract\` with a Bearer token. If you want the quickest path to the **Nimble prize track ($1,500)**, build something that searches for live data and acts on it autonomously.`
      );

    case 'clickhouse':
      return (
        `ClickHouse is a column-oriented database built for speed at scale — it's particularly good when you need to log a lot of events and query them fast. For an agent, that means it's perfect for storing everything your agent does: every API call, every decision, every output.\n\n` +
        `The way I'd think about using it in your project: any time your agent takes an action, write a row. Over the course of the hackathon that becomes a queryable history of your agent's behavior — which is genuinely useful for your demo and also a strong signal for Technical Implementation.\n\n` +
        `The Node.js client is \`@clickhouse/client\` and it's straightforward to set up. The one design trick worth knowing is **ReplacingMergeTree** — if you use that as your table engine, re-inserting a row with the same ID will deduplicate automatically, so you don't have to handle updates separately.\n\n` +
        `For the **ClickHouse prize ($1,000)** they're looking for either something that makes life measurably better or something with real community impact — the data angle needs to be meaningful, not just logging for the sake of it.`
      );

    case 'senso':
      return (
        `Senso is a knowledge base API — the idea is that your agent can store what it knows and learns in a structured, searchable, human-readable way, rather than just in a database that only machines can read.\n\n` +
        `The basic building block is a **document** stored in a **folder**. You write markdown content to it, and Senso makes it retrievable and citable. For an agent, this is useful anywhere you want to persist knowledge over time — research outputs, agent decisions, summaries, anything you'd want a person to be able to browse later.\n\n` +
        `The thing that's different about Senso compared to a regular database is that it's designed for AI-discoverable content. The documents are meant to be read by both humans and agents.\n\n` +
        `For the **Senso prize (3,000 credits)** the key requirement is that you use their content generation APIs and actually **publish** something — to \`cited.md\` or another public destination. Just storing data in the KB doesn't qualify. You need to close the loop from knowledge in → content out. Docs are at docs.senso.ai.`
      );

    default:
      return '';
  }
}
