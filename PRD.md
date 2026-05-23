# Hackathon Hank — tokens& Agentic Engineering Hack
## Product Requirements Document

**Event date:** May 23, 2026  
**Bot name:** Hackathon Hank (tokens& edition)  
**Discord guild:** `DISCORD_GUILD_ID=1278435478609072198`  
**Version:** 2.0 (post-Supabase, full sponsor-stack)

---

## Overview

Hackathon Hank is an AI-powered Discord bot that manages the full lifecycle of a hackathon: intake, automated judging, community Q&A, mentor support for sponsor tools, go/no-go submission reviews, and scheduled event reminders. All three sponsor tools (Nimble, ClickHouse, Senso) are used meaningfully in the core product.

---

## Architecture

```
Discord ──► index.ts
              ├── /submit modal ──► intakeAgent.ts ──► senso.ts (KB store)
              │                                    ──► clickhouse.ts (analytics)
              │                                    ──► githubTool.ts (repo check)
              │                                    ──► judgeAgent.ts (auto-score)
              │                                         └── nimble.ts (autonomy score)
              │
              ├── /review command ──► reviewAgent.ts ──► nimble.ts (deep scan)
              │                                       ──► rubric scoring + go/no-go
              │
              ├── @mention ──► commsAgent.ts ──► faq.ts (schedule, rules, scoring)
              │                             ──► mentorAgent.ts (sponsor tool help)
              │
              └── scheduler.ts ──► Community Organizer
                                    └── 30 min + 15 min reminders for each event milestone
```

### Storage layers

| Layer | Tool | Purpose |
|-------|------|---------|
| Knowledge Base | **Senso** (`tgr_*`) | Submission documents, audit trail, leaderboard |
| Analytics | **ClickHouse OSS** | Score history, event log, leaderboard queries |
| Web Research | **Nimble** | GitHub README extraction, web search for autonomy scoring |

---

## Slash Commands

### `/submit`
Intake flow. Opens a modal with:
- Team Name
- Team Members (Discord handles, comma-separated)
- GitHub Repo URL (must be public)
- Sponsor Tools Used (comma-separated, min 2)
- Live Demo Endpoint (optional, pinged for 200)

**Agent flow:**  
`intakeAgent` → checks GitHub repo → pings demo → creates Senso KB document → inserts ClickHouse row → triggers `judgeAgent` in background → DMs preliminary score

### `/review <github_url>`
Go/no-go pre-submission review. Uses Nimble to deep-scan the public GitHub repo and evaluate against all 5 judging criteria. Returns structured feedback:
- Per-criterion score estimates and gaps
- Explicit **"✅ Ready to submit to DevPost"** or **"🔧 Needs more work — here's why"** verdict
- Specific action items for any failing criteria

**Agent flow:**  
`reviewAgent` → `nimble.nimbleExtract(github_url)` → signal scoring → structured feedback

---

## Agent Functions

### 1. Intake Agent (`intakeAgent.ts`)
- Validates public GitHub repo (requires `README.md`)
- Pings demo endpoint (8s timeout)
- Creates Senso document with serialized submission JSON
- Fire-and-forget ClickHouse insert (analytics)
- Returns `ok: true | false` with typed reason codes

### 2. Judge Agent (`judgeAgent.ts`)
Runs automatically after intake. Scores:

| Criterion | Column | Method |
|-----------|--------|--------|
| Autonomy | `score_arch` | Nimble extracts README → 7 weighted signal patterns → 1–5 |
| Idea | `score_fin` | Mock 3 → human-judged at 5 PM |
| Technical Implementation | `score_safe` | Auto: README (+2), live demo (+2), pitch.md (+0.5), sponsor configs (+0.5) |
| Tool Use | `score_ux` | Auto: sponsor_tracks count (1=2, 2=3.5, 3+=5) |
| Presentation | `score_exec` | Mock 3 → human-judged at 5 PM |

Total = `round(((raw_avg - 1) / 4) * 100)`, shortlist threshold = 75/100.  
DMs team with preliminary score after processing.

### 3. Mentor Agent (`mentorAgent.ts`)
Handles sponsor tool integration questions via `@mention`. Covers:
- **Nimble** — search API, extract API, base URL, auth, response shapes
- **ClickHouse** — `@clickhouse/client`, connection, table schemas, query patterns
- **Senso** — KB folders, document CRUD, content generation, `cited.md` prize path
- "what tools are you using?" → Hank announces its own sponsor stack

### 4. Review Agent (`reviewAgent.ts`)
Deep pre-submission review via `/review <github_url>`:
- Extracts README with Nimble
- Scores each of the 5 criteria with signal analysis
- Returns go/no-go verdict with per-criterion feedback
- Gives actionable improvement suggestions if score < threshold

### 5. Community Organizer (`scheduler.ts`)
Posts 30-minute and 15-minute advance reminders to the announcements channel for each event milestone.

**Event schedule (all times ET, May 23, 2026):**

| Time | Event |
|------|-------|
| 9:00 AM | 🚪 Doors Open |
| 9:45 AM | 🎤 Keynote & Opening Remarks |
| 11:00 AM | 💻 Start Coding! |
| 1:30 PM | 🍕 Lunch |
| 4:30 PM | 📤 Project Submission Deadline |
| 5:00 PM | 👩‍💻 Finalists Presentations & Judging |
| 7:00 PM | 🏆 Awards Ceremony |

Reminder message format:
- 30 min: `⏰ 30 minutes until [Event Name]!`
- 15 min: `⚡ 15 minutes until [Event Name]! [event-specific CTA]`
- On-time: Announce the event itself

Channel: reads `DISCORD_ANNOUNCE_CHANNEL_ID` env var, falls back to guild text channel named `#announcements` or `#general`.

---

## Environment Variables

```
DISCORD_TOKEN=               # Bot token from Discord Developer Portal
DISCORD_CLIENT_ID=           # Application ID
DISCORD_GUILD_ID=            # Guild ID for slash command registration
DISCORD_ANNOUNCE_CHANNEL_ID= # (optional) Channel for event reminders; falls back to #announcements
SENSO_API_KEY=               # tgr_* API key from Senso dashboard
NIMBLE_API_KEY=              # Bearer token from Nimble dashboard
CLICKHOUSE_URL=              # http://clickhouse-hank:8123 (Docker) or localhost
CLICKHOUSE_USER=hank
CLICKHOUSE_PASSWORD=hankpass
CLICKHOUSE_DB=hank
```

---

## Judging Rubric (reference)

| Criterion | Weight | Auto-scored | Signal source |
|-----------|--------|-------------|---------------|
| Autonomy | 20% | ✅ | Nimble README scan |
| Idea | 20% | ❌ | Human judges |
| Technical Implementation | 20% | ✅ | Repo signals |
| Tool Use | 20% | ✅ | Sponsor tracks count |
| Presentation | 20% | ❌ | Human judges (5 PM) |

Shortlist threshold: **75 / 100**

---

## Sponsor Prize Requirements (quick reference)

- **Nimble** — use Search or Extract API meaningfully (not just a hello-world call)
- **ClickHouse** — aggregate, query, or visualize data at scale; "better life" or "community impact" theme
- **Senso.ai** — use content generation APIs; publish to `cited.md` or a public destination (ingestion alone does not qualify)
- **Payment rails** (bonus) — x402, MPP, CDP, agentic.market all count toward Autonomy + Tool Use scores
