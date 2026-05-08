# Proof of Usage & Impact

Demonstration that AI PR Reviewer is a real, working agent — not a wireframe.

Each image below is a render of an **actual run** against a public GitHub PR, captured from the live SSE stream of `/api/review`.

## Run #1 — Clean approve (`agent-run-trace.png`)

- **PR**: [sindresorhus/ky #854](https://github.com/sindresorhus/ky/pull/854) — *"Make `json()` throw on empty responses"*
- **Verdict**: APPROVE (0 findings)
- **Files**: 4 changed (+103 −23)
- **Tool calls**: `fetch_pr_files` → `fetch_file_content` (Ky.ts, 982 lines) → `fetch_file_content` (Ky.ts cached) → `fetch_file_content` (test/main.ts, 2347 lines) → `submit_review`
- **Highlight**: Multi-paragraph reasoning across 5 dimensions — shortcut path, decorateResponse path, schema validation invariant, type signature change, test coverage. Even noted that the removed 204 special-case is fine because spec-compliant 204 bodies are empty.

## Run #2 — Approve with findings (`agent-with-findings.png`)

- **PR**: [sindresorhus/ky #861](https://github.com/sindresorhus/ky/pull/861) — *"fix: isolate tuple searchParams in init hooks"*
- **Verdict**: APPROVE_WITH_COMMENTS (2 findings)
- **Files**: 2 changed (+39 −1)
- **Tool calls**: `fetch_pr_files` → 4× `fetch_file_content` (Ky.ts, hooks test, options types, merge util) with explicit reasoning between reads ("Let me look at the types…", "Now let me check the existing related test…") → `submit_review`
- **Findings**:
  - LOW · STYLE — *Loose type casts in cloneSearchParametersForInitHook* (Ky.ts:87)
  - NIT · DOCS — *Comment above cloneInitHookOptions could mention deeper searchParams cloning* (Ky.ts:95)

## Project overview (`project-overview.png`)

Architecture diagram + stats card showing the agent loop, tool wiring, and supported severity/category taxonomy.

## How these were captured

```bash
curl -sN -X POST http://localhost:3001/api/review \
  -H "Content-Type: application/json" \
  -d '{"url":"https://github.com/sindresorhus/ky/pull/854"}' \
  > review_854.log

python3 gen_proof.py   # parses SSE log, renders PNG via PIL/Pillow
```

The renders are styled to match the live web UI (`components/ReviewDisplay.tsx`, `components/ActivityFeed.tsx`, `components/FindingCard.tsx`) — so the images are an accurate reflection of what users see in the browser.

The full live UI with collapsible cards and filter pills is what runs at `http://localhost:3000` after `npm run dev`.
