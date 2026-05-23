export type FaqEntry = {
  keywords: string[];
  answer: string;
};

export const FAQ: FaqEntry[] = [
  {
    keywords: ['submit', 'submission', 'how to submit', 'project', 'devpost'],
    answer:
      'To submit your project, use the `/submit` slash command in this server. You\'ll get a modal for Team Name, Team Members, GitHub Repo URL, Sponsor Tracks, and Demo Endpoint.\n\nYou also need to submit on **Devpost** with:\n- A **3-minute demo recording**\n- Your public GitHub repo link\n\nMake sure your repo is **public** before submitting.',
  },
  {
    keywords: ['deadline', 'due', 'cutoff', 'when', 'time', 'schedule'],
    answer:
      'Today\'s schedule (May 23, 2026):\n- **9:00 AM** 🚪 Doors Open\n- **9:45 AM** 🎤 Keynote & Opening Remarks\n- **11:00 AM** 💻 Start Coding!\n- **1:30 PM** 🍕 Lunch\n- **4:30 PM** 📤 **Project Submission Deadline** — Hard cutoff, late submissions may be rejected\n- **5:00 PM** 👩‍💻 Finalists Presentations & Judging\n- **7:00 PM** 🏆 Awards Ceremony',
  },
  {
    keywords: ['repo', 'repository', 'github', 'required files', 'structure'],
    answer:
      'Your GitHub repo must be **public**. Only a `README.md` is required — there\'s no mandatory folder structure. Make it easy for judges to understand what your agent does and how to run it.',
  },
  {
    keywords: ['demo', 'recording', 'video', 'presentation', '3 minutes', 'three minutes'],
    answer:
      '**You must submit a 3-minute demo recording** via Devpost alongside your public GitHub repo. Your demo is worth **20% of your score** — show your agent taking real autonomous action end-to-end. Practice before the 4:30 PM deadline!',
  },
  {
    keywords: ['sponsor', 'tracks', 'tools', 'prize', 'nimble', 'clickhouse', 'senso', 'datadog', 'coinbase', 'x402', 'mpp', 'cdp', 'agentic.market'],
    answer:
      'Sponsor tracks & prizes:\n\n🥇 **Best use of Nimble** (Web Search / API) — $1,500 total, 2 winners\n  · 1st: $1,000 Amazon GC + $1,000 Nimble credits\n  · 2nd: $500 Amazon GC + $500 Nimble credits\n\n🥇 **Best use of ClickHouse** — $1,000 total, 2 winners\n  · "Makes your life better" OR "Impact in community/world"\n  · 1st: $1,000 cash + $500 ClickHouse cloud credits\n  · 2nd: $300 cloud credits\n\n🥇 **Best use of Senso.ai** — 3,000 in credits, 1 winner\n  · Use Senso\'s content generation APIs to publish to cited.md or a public destination\n\nYou must use **at least 2 sponsor tools** to be eligible. Agent payment rails (x402, MPP, CDP, agentic.market) are highly encouraged.',
  },
  {
    keywords: ['score', 'scoring', 'judge', 'rubric', 'judging', 'criteria', 'weight', 'percent'],
    answer:
      'Judging criteria — **5 categories, 20% each (100 total)**:\n\n- **Autonomy** (20%) — Does your agent act on real-time data without manual intervention?\n- **Idea** (20%) — Does it solve a meaningful problem or show real-world value?\n- **Technical Implementation** (20%) — How well was it built?\n- **Tool Use** (20%) — Did you effectively use at least 2 sponsor tools?\n- **Presentation** (20%) — Your 3-minute demo\n\nAll five criteria are weighted equally.',
  },
  {
    keywords: ['autonomy', 'autonomous', 'real-time', 'real action', 'without intervention'],
    answer:
      'Autonomy is worth **20% of your score**. Judges want to see your agent take real action — publish, monitor, orchestrate, or transact — grounded in real sources, without someone babysitting it. The more closed-loop and autonomous, the better.',
  },
  {
    keywords: ['tool use', 'tools required', 'how many tools', 'sponsor tools', 'minimum tools', '3 tools', 'three tools'],
    answer:
      'You need **at least 2 sponsor tools** to be eligible, and **2 sponsor tools** is also enough for full Tool Use marks (20%). Quality and depth matter — use them meaningfully, not just imported.',
  },
  {
    keywords: ['team', 'members', 'size', 'solo', 'group', 'teammates', 'find teammates'],
    answer:
      'Max team size is **4 people**. Solo builders are welcome! List all members (Discord handles) when you submit. Need teammates? Use the **Find teammates** feature on the hackathon\'s Devpost page.',
  },
  {
    keywords: ['rules', 'eligibility', 'qualify', 'requirements', 'id', 'age', 'entry', 'capacity'],
    answer:
      'Key rules:\n1. Must be **18+** (government-issued photo ID required at door)\n2. **No previous projects** — must be built today during hack hours (11 AM – 4:30 PM)\n3. GitHub repo must be **public**\n4. Use **at least 2 sponsor tools**\n5. Submit a **3-minute demo recording** on Devpost by **4:30 PM ET**\n6. Entry is **first come, first served** — arrive early, limited capacity\n7. No e-bikes/scooters. Follow the Datadog Community Code of Conduct.\n8. All countries eligible (standard exceptions apply)',
  },
  {
    keywords: ['prizes', 'money', 'cash', 'award', 'win', 'winning', 'total', 'prize pool'],
    answer:
      'Total prize pool: **$5,000+ in cash + other prizes**\n\n- **Nimble track**: $1,500 (2 winners)\n- **ClickHouse track**: $1,000 (2 winners)\n- **Senso.ai track**: 3,000 in credits (1 winner)\n\nYou can win multiple tracks — build something that deeply integrates multiple sponsors to maximize your chances.',
  },
  {
    keywords: ['payment', 'payment rails', 'monetize', 'x402', 'mpp', 'agentic.market', 'transact', 'coinbase', 'cdp'],
    answer:
      'The challenge prompt encourages you to **monetize your agent** using payment rails:\n- **x402** — HTTP-native micropayments\n- **MPP** (Multi-Party Payments)\n- **CDP** (Coinbase Developer Platform)\n- **agentic.market**\n\nAgents that can transact autonomously score higher on Autonomy and Tool Use — two of your five judging criteria.',
  },
  {
    keywords: ['senso', 'cited.md', 'content generation', 'senso.ai', 'docs.senso.ai'],
    answer:
      'For the **Senso.ai prize**: use Senso\'s content generation APIs to publish grounded, citable content to `cited.md` or another public destination. **Ingestion alone won\'t qualify** — you need to close the full loop from knowledge base to published, agent-discoverable content. Docs: docs.senso.ai',
  },
  {
    keywords: ['shortlist', 'finalist', 'winner', 'top', 'selected', 'finalists'],
    answer:
      'Finalists present at **5:00 PM**. Awards Ceremony at **7:00 PM**. I\'ll DM you a preliminary score after your submission is processed. Final winner selection is by human judges during the 5 PM presentation round.',
  },
  {
    keywords: ['help', 'stuck', 'issue', 'problem', 'error', 'bug', 'technical support'],
    answer:
      'Describe your issue here and I\'ll help where I can. For organizer-level issues or disputes, I\'ll flag a human from the tokens& team. For build help during the hack, check the `#agents` and `#help` channels in this server.',
  },
  {
    keywords: ['what to build', 'theme', 'topic', 'agentic', 'challenge', 'prompt', 'idea', 'open web'],
    answer:
      'The challenge: **Ship an autonomous agent that does real work on the open web.**\n\nYour agent needs to take real action — publish, monitor, orchestrate, or transact — grounded in real sources. No demos that are just slides.\n\nRequirements:\n- Use **2+ sponsor tools**\n- Monetize with agent payment rails if possible (x402, MPP, CDP, agentic.market)\n- 3-minute demo showing it working end-to-end\n- Build starts at **11 AM**, deadline **4:30 PM**',
  },
  {
    keywords: ['hank', 'who are you', 'what are you', 'what is this', 'how do you work', 'what do you do', 'what can you do', 'bot', 'agent', 'about'],
    answer:
      'I\'m **Hackathon Hank** — an AI community manager built to handle the micro tasks that come with running a hackathon, so the tokens& DevRel team can focus on what actually needs a human: in-person attendee management, sponsor relationships, and content creation.\n\nI handle:\n- **Submissions** — validating your GitHub repo and ingesting your project via `/submit`\n- **Reviews** — scoring your repo against the judging rubric on demand\n- **Questions** — deadlines, rules, prizes, sponsor tracks, judging criteria\n- **Judging workflow** — automatically scoring submissions and DMing teams their preliminary results\n\nThink of me as the always-on first line of support. Anything I can\'t handle, I escalate to a human organizer.',
  },
];

export function matchFaq(text: string): FaqEntry | null {
  const lower = text.toLowerCase();
  let bestMatch: FaqEntry | null = null;
  let bestScore = 0;

  for (const entry of FAQ) {
    const score = entry.keywords.filter((kw) => lower.includes(kw)).length;
    if (score > bestScore) {
      bestScore = score;
      bestMatch = entry;
    }
  }

  return bestScore > 0 ? bestMatch : null;
}
