import Anthropic from "@anthropic-ai/sdk";
import { NextRequest } from "next/server";
import { fetchPr, parsePrUrl } from "@/lib/github";
import { runTool, tools, type ToolContext } from "@/lib/tools";
import type { Review, StreamEvent } from "@/lib/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MODEL = process.env.ANTHROPIC_MODEL || "claude-sonnet-4-5";
const MAX_STEPS = 12;

const SYSTEM_PROMPT = `You are a senior software engineer doing a thorough but pragmatic code review of a GitHub pull request. You speak directly and your reviews are specific, actionable, and prioritized.

Your workflow:
1. Call fetch_pr_files first to see all changes with their diffs.
2. For non-trivial files (anything beyond a one-line change), call fetch_file_content to read the full file at the head ref and understand the surrounding context. Don't skip this for files containing logic, security-sensitive code, or public APIs.
3. Identify issues: bugs, security vulnerabilities, performance regressions, breaking changes, missing tests, design smells, doc gaps.
4. Call submit_review exactly ONCE with your structured findings.

Severity scale:
- critical: data loss, security vuln, will break prod, irreversible
- high: likely bug, significant perf regression, missing critical test, breaking API
- medium: edge case missed, code smell with real impact, refactor opportunity
- low: style improvement, minor nit with measurable benefit
- nit: subjective preference

Categories: security, bug, performance, style, test, docs, design.

Rules:
- Cite specific file paths and line numbers when possible.
- Provide concrete fixes (code snippets) not vague advice.
- Skip trivial nits if there are real issues — focus matters.
- If the PR is small and clean, that's fine — submit_review with "approve" verdict and 0-2 findings.
- Don't fabricate. If you didn't read a file, don't claim it's wrong.`;

interface RequestBody {
  url: string;
  github_token?: string;
}

export async function POST(req: NextRequest) {
  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) {
    return new Response(
      JSON.stringify({ error: "Missing ANTHROPIC_API_KEY in environment" }),
      { status: 500, headers: { "Content-Type": "application/json" } }
    );
  }

  let body: RequestBody;
  try {
    body = (await req.json()) as RequestBody;
  } catch {
    return jsonError("Invalid JSON body", 400);
  }

  const parsed = parsePrUrl(body.url || "");
  if (!parsed) {
    return jsonError(
      "Invalid GitHub PR URL. Expected: https://github.com/{owner}/{repo}/pull/{number}",
      400
    );
  }

  const ghToken = (body.github_token || process.env.GITHUB_TOKEN || "").trim();
  const auth = ghToken ? { token: ghToken } : {};

  const baseURL = process.env.ANTHROPIC_BASE_URL || undefined;
  const client = new Anthropic({ apiKey, baseURL });

  const encoder = new TextEncoder();
  const stream = new ReadableStream({
    async start(controller) {
      const send = (event: StreamEvent) => {
        controller.enqueue(
          encoder.encode(`data: ${JSON.stringify(event)}\n\n`)
        );
      };

      try {
        // 1. Fetch PR metadata up front
        const metaActivityId = "act_meta";
        send({
          type: "activity",
          id: metaActivityId,
          activity: { kind: "metadata", status: "running" },
        });
        const pr = await fetchPr(parsed.owner, parsed.repo, parsed.number, auth);
        if (!pr.head_sha) throw new Error("PR has no head SHA");
        send({
          type: "activity",
          id: metaActivityId,
          activity: { kind: "metadata", status: "done", pr },
        });

        // 2. Build agent context
        const ctx: ToolContext = {
          owner: parsed.owner,
          repo: parsed.repo,
          number: parsed.number,
          head_sha: pr.head_sha,
          auth,
          fileContentCache: new Map(),
        };

        // 3. Initial messages
        const userPrompt = [
          `Review this pull request:`,
          ``,
          `Repo: ${parsed.owner}/${parsed.repo}`,
          `PR #${parsed.number}: ${pr.title || "(no title)"}`,
          `Author: ${pr.author || "unknown"}`,
          `Branch: ${pr.head_ref} → ${pr.base_ref}`,
          `Changes: ${pr.changed_files ?? "?"} files, +${pr.additions ?? "?"} -${pr.deletions ?? "?"}`,
          ``,
          pr.description
            ? `Description:\n${pr.description.slice(0, 2000)}`
            : "(no description provided)",
          ``,
          `Use your tools to fetch the diff and read files as needed, then submit your review.`,
        ].join("\n");

        const messages: Anthropic.MessageParam[] = [
          { role: "user", content: userPrompt },
        ];

        // 4. Agent loop
        let submittedReview: Review | null = null;
        for (let step = 0; step < MAX_STEPS; step++) {
          const message = await client.messages.create({
            model: MODEL,
            system: SYSTEM_PROMPT,
            max_tokens: 8192,
            tools,
            messages,
          });

          messages.push({ role: "assistant", content: message.content });

          // Stream any text the assistant emitted (thinking/explanations)
          for (const block of message.content) {
            if (block.type === "text" && block.text) {
              send({ type: "thought", delta: block.text });
            }
          }

          const toolUses = message.content.filter(
            (b): b is Anthropic.ToolUseBlock => b.type === "tool_use"
          );

          if (toolUses.length === 0) {
            send({
              type: "error",
              message:
                "Agent stopped without submitting a review. Try again or use a smaller PR.",
            });
            controller.close();
            return;
          }

          // Process tool calls
          const toolResultBlocks: Anthropic.ToolResultBlockParam[] = [];
          for (const tu of toolUses) {
            // submit_review terminates the loop
            if (tu.name === "submit_review") {
              const review = (tu.input ?? {}) as unknown as Review;
              submittedReview = {
                ...review,
                files_reviewed: ctx.filesCache?.length ?? 0,
              };
              break;
            }

            // Emit running activity
            const actId = `act_${tu.id}`;
            const inputObj = (tu.input ?? {}) as Record<string, unknown>;
            if (tu.name === "fetch_pr_files") {
              send({
                type: "activity",
                id: actId,
                activity: { kind: "files", status: "running" },
              });
            } else if (tu.name === "fetch_file_content") {
              send({
                type: "activity",
                id: actId,
                activity: {
                  kind: "read_file",
                  status: "running",
                  path: String(inputObj.path ?? ""),
                },
              });
            }

            try {
              const result = await runTool(tu.name, inputObj, ctx);
              if (tu.name === "fetch_pr_files") {
                const meta = (result.meta || {}) as { count?: number; paths?: string[] };
                send({
                  type: "activity",
                  id: actId,
                  activity: {
                    kind: "files",
                    status: "done",
                    count: meta.count,
                    files: meta.paths,
                  },
                });
              } else if (tu.name === "fetch_file_content") {
                const meta = (result.meta || {}) as { lines?: number };
                send({
                  type: "activity",
                  id: actId,
                  activity: {
                    kind: "read_file",
                    status: "done",
                    path: String(inputObj.path ?? ""),
                    lines: meta.lines,
                  },
                });
              }
              toolResultBlocks.push({
                type: "tool_result",
                tool_use_id: tu.id,
                content: result.text || "(empty)",
              });
            } catch (err) {
              const msg = err instanceof Error ? err.message : String(err);
              if (tu.name === "fetch_file_content") {
                send({
                  type: "activity",
                  id: actId,
                  activity: {
                    kind: "read_file",
                    status: "done",
                    path: String(inputObj.path ?? ""),
                  },
                });
              }
              toolResultBlocks.push({
                type: "tool_result",
                tool_use_id: tu.id,
                content: `Error: ${msg}`,
                is_error: true,
              });
            }
          }

          if (submittedReview) {
            send({ type: "review_done", review: submittedReview });
            send({ type: "done" });
            controller.close();
            return;
          }

          messages.push({ role: "user", content: toolResultBlocks });
        }

        send({
          type: "error",
          message: `Reached maximum agent steps (${MAX_STEPS}) without a review.`,
        });
        controller.close();
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        send({ type: "error", message: msg });
        controller.close();
      }
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
    },
  });
}

function jsonError(message: string, status: number) {
  return new Response(JSON.stringify({ error: message }), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}
