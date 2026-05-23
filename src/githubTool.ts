export type RepoSanityResult = {
  ok: boolean;
  isPublic: boolean;
  hasPitchMd: boolean;
  hasReadme: boolean;
  hasSponsorConfigs: boolean;
  missingFiles: string[];
};

function parseGithubUrl(rawUrl: string): { owner: string; repo: string } | null {
  try {
    const url = new URL(rawUrl.trim());
    const parts = url.pathname.replace(/^\//, '').replace(/\.git$/, '').split('/');
    if (parts.length < 2) return null;
    return { owner: parts[0], repo: parts[1] };
  } catch {
    return null;
  }
}

export async function checkRepo(githubUrl: string): Promise<RepoSanityResult> {
  const parsed = parseGithubUrl(githubUrl);
  if (!parsed) {
    return { ok: false, isPublic: false, hasPitchMd: false, hasReadme: false, hasSponsorConfigs: false, missingFiles: ['(invalid URL)'] };
  }

  const { owner, repo } = parsed;
  const headers: Record<string, string> = { 'Accept': 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28' };
  if (process.env.GITHUB_TOKEN) headers['Authorization'] = `Bearer ${process.env.GITHUB_TOKEN}`;

  // Check repo is public
  const repoRes = await fetch(`https://api.github.com/repos/${owner}/${repo}`, { headers });
  if (!repoRes.ok) {
    return { ok: false, isPublic: false, hasPitchMd: false, hasReadme: false, hasSponsorConfigs: false, missingFiles: ['repo not found or private'] };
  }
  const repoData = await repoRes.json() as { private: boolean };
  if (repoData.private) {
    return { ok: false, isPublic: false, hasPitchMd: false, hasReadme: false, hasSponsorConfigs: false, missingFiles: ['repo must be public'] };
  }

  // Fetch root tree
  const treeRes = await fetch(`https://api.github.com/repos/${owner}/${repo}/git/trees/HEAD?recursive=1`, { headers });
  if (!treeRes.ok) {
    return { ok: false, isPublic: true, hasPitchMd: false, hasReadme: false, hasSponsorConfigs: false, missingFiles: ['could not read repo tree'] };
  }
  const treeData = await treeRes.json() as { tree: Array<{ path: string; type: string }> };
  const paths = treeData.tree.map((n) => n.path.toLowerCase());

  const hasPitchMd = paths.includes('pitch.md');
  const hasReadme = paths.some((p) => p === 'readme.md');
  const hasSponsorConfigs = paths.some((p) => p.startsWith('sponsor-configs/') || p === 'sponsor-configs');

  // tokens& only requires README.md — pitch.md and sponsor-configs/ are optional scoring signals
  const missingFiles: string[] = [];
  if (!hasReadme) missingFiles.push('README.md');

  return {
    ok: missingFiles.length === 0,
    isPublic: true,
    hasPitchMd,
    hasReadme,
    hasSponsorConfigs,
    missingFiles,
  };
}
