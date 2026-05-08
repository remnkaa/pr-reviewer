import type Anthropic from "@anthropic-ai/sdk";
import {
  fetchPrFiles,
  fetchFileContent,
  type GhAuth,
  type PrFile,
} from "./github";

export const tools: Anthropic.Tool[] = [
  {
    name: "fetch_pr_files",
    description:
      "Get the list of files changed in this PR, with their unified-diff patches. Call this first to see what changed. Returns up to 300 files; if a file's diff is too large, GitHub omits the patch.",
    input_schema: {
      type: "object",
      properties: {},
      required: [],
    },
  },
  {
    name: "fetch_file_content",
    description:
      "Read the FULL content of a file at the PR's head ref. Use this when the diff alone is not enough to evaluate the change (e.g., to see surrounding context, related functions, types). Prefer reading files you actually need to review deeply, not all of them.",
    input_schema: {
      type: "object",
      properties: {
        path: {
          type: "string",
          description: "Path of the file relative to the repo root.",
        },
      },
      required: ["path"],
    },
  },
  {
    name: "submit_review",
    description:
      "Submit your final structured review. Call this exactly once when you are done analyzing the PR. After this, no more tools can be called.",
    input_schema: {
      type: "object",
      properties: {
        verdict: {
          type: "string",
          enum: [
            "approve",
            "approve_with_comments",
            "request_changes",
            "block",
          ],
          description:
            "Overall verdict. 'block' = critical security/data-loss issue; 'request_changes' = needs work before merge; 'approve_with_comments' = good with non-blocking suggestions; 'approve' = ship it.",
        },
        summary: {
          type: "string",
          description:
            "1-3 sentence executive summary of the PR and your verdict.",
        },
        missing_tests: {
          type: "boolean",
          description: "True if the PR introduces logic without adequate tests.",
        },
        breaking_changes: {
          type: "boolean",
          description: "True if the PR introduces backwards-incompatible changes.",
        },
        findings: {
          type: "array",
          description:
            "List of specific findings. Sort by severity (critical first). Skip nits if there are bigger issues. Be specific and actionable.",
          items: {
            type: "object",
            properties: {
              severity: {
                type: "string",
                enum: ["critical", "high", "medium", "low", "nit"],
              },
              category: {
                type: "string",
                enum: [
                  "security",
                  "bug",
                  "performance",
                  "style",
                  "test",
                  "docs",
                  "design",
                ],
              },
              title: {
                type: "string",
                description: "Short title (≤80 chars).",
              },
              file: {
                type: "string",
                description: "Path of the file the finding applies to.",
              },
              line_start: { type: "number" },
              line_end: { type: "number" },
              problem: {
                type: "string",
                description: "What is wrong and why it matters.",
              },
              suggestion: {
                type: "string",
                description: "Concrete fix or change to make.",
              },
              code_before: {
                type: "string",
                description:
                  "The problematic code snippet (small, just the relevant lines).",
              },
              code_after: {
                type: "string",
                description: "Suggested replacement code (small).",
              },
            },
            required: [
              "severity",
              "category",
              "title",
              "file",
              "problem",
              "suggestion",
            ],
          },
        },
      },
      required: ["verdict", "summary", "findings"],
    },
  },
];

export interface ToolContext {
  owner: string;
  repo: string;
  number: number;
  head_sha: string;
  auth: GhAuth;
  // Cache so the agent doesn't re-fetch the same file
  fileContentCache: Map<string, string>;
  filesCache?: PrFile[];
}

export interface ToolRunResult {
  text: string;
  meta?: Record<string, unknown>;
}

export async function runTool(
  name: string,
  input: Record<string, unknown>,
  ctx: ToolContext
): Promise<ToolRunResult> {
  switch (name) {
    case "fetch_pr_files":
      return runFetchPrFiles(ctx);
    case "fetch_file_content":
      return runFetchFileContent(input, ctx);
    case "submit_review":
      // Handled specially in the agent loop; never executed here.
      return { text: "" };
    default:
      throw new Error(`Unknown tool: ${name}`);
  }
}

async function runFetchPrFiles(ctx: ToolContext): Promise<ToolRunResult> {
  if (!ctx.filesCache) {
    ctx.filesCache = await fetchPrFiles(ctx.owner, ctx.repo, ctx.number, ctx.auth);
  }
  const files = ctx.filesCache;
  // Build a compact textual representation
  const lines: string[] = [];
  lines.push(`Total changed files: ${files.length}`);
  lines.push("");
  let truncated = 0;
  for (const f of files) {
    lines.push(
      `--- ${f.filename} (${f.status}, +${f.additions} -${f.deletions})`
    );
    if (f.previous_filename) lines.push(`renamed from: ${f.previous_filename}`);
    if (f.patch) {
      const patch = f.patch.length > 8000 ? f.patch.slice(0, 8000) + "\n[…patch truncated]" : f.patch;
      if (f.patch.length > 8000) truncated++;
      lines.push("```diff");
      lines.push(patch);
      lines.push("```");
    } else {
      lines.push("(no patch — file is binary or too large; use fetch_file_content if needed)");
    }
    lines.push("");
  }
  if (truncated > 0) {
    lines.push(`Note: ${truncated} patch(es) were truncated. Use fetch_file_content for full context.`);
  }
  return {
    text: lines.join("\n"),
    meta: {
      count: files.length,
      paths: files.map((f) => f.filename),
    },
  };
}

async function runFetchFileContent(
  input: Record<string, unknown>,
  ctx: ToolContext
): Promise<ToolRunResult> {
  const path = String(input.path ?? "").trim();
  if (!path) throw new Error("path is required");
  if (ctx.fileContentCache.has(path)) {
    return { text: ctx.fileContentCache.get(path)!, meta: { cached: true } };
  }
  const content = await fetchFileContent(
    ctx.owner,
    ctx.repo,
    ctx.head_sha,
    path,
    ctx.auth
  );
  // Cap very large files to avoid blowing up context window
  const MAX = 60_000;
  const capped =
    content.length > MAX
      ? content.slice(0, MAX) + `\n[… file truncated, total ${content.length} chars]`
      : content;
  ctx.fileContentCache.set(path, capped);
  return {
    text: capped,
    meta: { lines: capped.split("\n").length, truncated: content.length > MAX },
  };
}
