# AI PR Reviewer

Senior-level code reviewer for any GitHub pull request. Paste a PR URL → an agentic Claude reviewer fetches the diff, reads relevant files for context, and returns a structured review with severity-tagged findings, categories, and concrete code fixes.

## How it works

```
GitHub PR URL
      │
      ▼
┌────────────────────────────────────────┐
│  /api/review (agent loop)              │
│                                        │
│  1. Fetch PR metadata (REST API)       │
│  2. Agent calls fetch_pr_files →       │
│     gets diffs for all changed files   │
│  3. Agent selectively calls            │
│     fetch_file_content for context     │
│  4. Agent calls submit_review →        │
│     structured findings + verdict      │
└────────────────────────────────────────┘
      │ SSE stream
      ▼
Live activity feed + collapsible
findings cards in the UI
```

The agent loop runs up to 12 steps. Each step Claude decides: read another file? Submit the review? The model autonomously prioritizes which files actually need deep inspection vs which can be judged from diff alone.

## Features

- **Real agentic flow** — Claude uses 3 tools (`fetch_pr_files`, `fetch_file_content`, `submit_review`) and decides the review strategy itself.
- **Structured output via tool-call** — Final review is forced through a JSON schema (verdict, summary, findings[]) so the UI can render it nicely with filters, severity badges, and inline diffs.
- **Live activity feed** — Watch the agent fetch files, read source, and reason in real time via SSE streaming.
- **Severity + category taxonomy** — Findings tagged with severity (`critical`/`high`/`medium`/`low`/`nit`) and category (`security`/`bug`/`performance`/`style`/`test`/`docs`/`design`).
- **Inline diff suggestions** — Each finding can include `code_before` / `code_after` rendered as a colored unified diff.
- **Filter pills** — Filter findings by severity or category once the review lands.
- **Optional GitHub PAT** — For private repos or to dodge the 60 req/hr unauthenticated rate limit. Stored only in localStorage.
- **Works with any Anthropic-compatible API** — Set `ANTHROPIC_BASE_URL` to use SwiftRouter, OpenRouter, or self-hosted proxies.

## Setup

```bash
npm install
cp .env.example .env.local
# Add your ANTHROPIC_API_KEY (and optionally ANTHROPIC_BASE_URL, GITHUB_TOKEN)
npm run dev
```

Open http://localhost:3000.

## Configuration

| Env | Required | Description |
|-----|----------|-------------|
| `ANTHROPIC_API_KEY` | yes | Anthropic API key (or compatible proxy key) |
| `ANTHROPIC_MODEL` | no | Default `claude-sonnet-4-5`. Any Claude model with tool-use support |
| `ANTHROPIC_BASE_URL` | no | Override base URL. E.g. `https://api.swiftrouter.com` |
| `GITHUB_TOKEN` | no | Server-side GitHub token (overridden per-request if user provides one in UI) |

## Try it

A few clean PRs to test against (already wired into the UI as quick-pick buttons):

- `https://github.com/sindresorhus/is-plain-obj/pull/19` — small Node version bump
- `https://github.com/facebook/react/pull/28117`
- `https://github.com/vercel/next.js/pull/71860`

Or paste any public PR URL of your own.

## Project structure

```
app/
  api/review/route.ts       Agent loop, tool dispatch, SSE protocol
  page.tsx                  Mounts <Reviewer />
  layout.tsx · globals.css
components/
  Reviewer.tsx              Top-level state machine, SSE parser, form
  ActivityFeed.tsx          Live tool-call activity log
  ReviewDisplay.tsx         Verdict card + filters + findings list
  FindingCard.tsx           Per-finding card (severity, code diff)
  DiffViewer.tsx            Unified-diff renderer
lib/
  github.ts                 GitHub REST API helpers
  tools.ts                  Anthropic tool schemas + handlers + ctx
  types.ts                  Shared types (Finding, Review, StreamEvent)
```

## Adding capabilities

- **More tools**: e.g. `fetch_commit_messages` (read recent commits for style consistency), `lookup_dep_changelog` (when package.json bumps deps). Add the schema to `tools` array, implement the handler, and add an activity-feed renderer.
- **GitHub posting**: Wire the structured `Review` to the GitHub Reviews API (`POST /repos/{owner}/{repo}/pulls/{n}/reviews`) to actually leave the comments on the PR.
- **Cost meter**: Track input/output tokens per step, surface in the activity feed.
