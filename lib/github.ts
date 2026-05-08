import type { PrInfo } from "./types";

const GH_API = "https://api.github.com";

export interface GhAuth {
  token?: string;
}

function headers(auth: GhAuth) {
  const h: Record<string, string> = {
    Accept: "application/vnd.github+json",
    "X-GitHub-Api-Version": "2022-11-28",
    "User-Agent": "pr-reviewer/1.0",
  };
  if (auth.token) h.Authorization = `Bearer ${auth.token}`;
  return h;
}

export function parsePrUrl(url: string): {
  owner: string;
  repo: string;
  number: number;
} | null {
  try {
    const u = new URL(url.trim());
    if (!/^github\.com$/i.test(u.hostname)) return null;
    const m = u.pathname.match(/^\/([^/]+)\/([^/]+)\/pull\/(\d+)/);
    if (!m) return null;
    return { owner: m[1], repo: m[2], number: Number(m[3]) };
  } catch {
    return null;
  }
}

export async function fetchPr(
  owner: string,
  repo: string,
  number: number,
  auth: GhAuth
): Promise<PrInfo> {
  const res = await fetch(`${GH_API}/repos/${owner}/${repo}/pulls/${number}`, {
    headers: headers(auth),
  });
  if (!res.ok) {
    const body = await res.text();
    throw new Error(`GitHub PR fetch failed (${res.status}): ${body.slice(0, 200)}`);
  }
  const d = (await res.json()) as Record<string, unknown>;
  const head = d.head as { sha?: string; ref?: string } | undefined;
  const base = d.base as { sha?: string; ref?: string } | undefined;
  const user = d.user as { login?: string } | undefined;
  return {
    owner,
    repo,
    number,
    title: d.title as string | undefined,
    description: d.body as string | undefined,
    state: d.state as string | undefined,
    base_sha: base?.sha,
    head_sha: head?.sha,
    base_ref: base?.ref,
    head_ref: head?.ref,
    author: user?.login,
    changed_files: d.changed_files as number | undefined,
    additions: d.additions as number | undefined,
    deletions: d.deletions as number | undefined,
  };
}

export interface PrFile {
  filename: string;
  status: string;
  additions: number;
  deletions: number;
  changes: number;
  patch?: string;
  previous_filename?: string;
}

export async function fetchPrFiles(
  owner: string,
  repo: string,
  number: number,
  auth: GhAuth
): Promise<PrFile[]> {
  // Paginate up to 300 files
  const out: PrFile[] = [];
  for (let page = 1; page <= 3; page++) {
    const res = await fetch(
      `${GH_API}/repos/${owner}/${repo}/pulls/${number}/files?per_page=100&page=${page}`,
      { headers: headers(auth) }
    );
    if (!res.ok) {
      const body = await res.text();
      throw new Error(
        `GitHub PR files fetch failed (${res.status}): ${body.slice(0, 200)}`
      );
    }
    const arr = (await res.json()) as PrFile[];
    out.push(...arr);
    if (arr.length < 100) break;
  }
  return out;
}

export async function fetchFileContent(
  owner: string,
  repo: string,
  ref: string,
  path: string,
  auth: GhAuth
): Promise<string> {
  const safePath = path
    .split("/")
    .map((p) => encodeURIComponent(p))
    .join("/");
  const res = await fetch(
    `${GH_API}/repos/${owner}/${repo}/contents/${safePath}?ref=${encodeURIComponent(ref)}`,
    { headers: { ...headers(auth), Accept: "application/vnd.github.raw" } }
  );
  if (!res.ok) {
    const body = await res.text();
    throw new Error(
      `GitHub file fetch failed for ${path} (${res.status}): ${body.slice(0, 200)}`
    );
  }
  return res.text();
}
