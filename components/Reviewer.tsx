"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  GitPullRequest,
  Sparkles,
  Lock,
  Eye,
  EyeOff,
  Loader2,
  ChevronDown,
  ChevronRight,
  AlertCircle,
  Square,
  Github,
  ExternalLink,
} from "lucide-react";
import type { Activity, Review, StreamEvent } from "@/lib/types";
import { ActivityFeed } from "./ActivityFeed";
import { ReviewDisplay } from "./ReviewDisplay";

type Status = "idle" | "running" | "done" | "error";

interface ActivityItem {
  id: string;
  activity: Activity;
}

const TOKEN_STORAGE_KEY = "pr-reviewer:gh-token";
const URL_STORAGE_KEY = "pr-reviewer:last-url";

const SAMPLE_PRS = [
  {
    label: "facebook/react #28117",
    url: "https://github.com/facebook/react/pull/28117",
  },
  {
    label: "vercel/next.js #71860",
    url: "https://github.com/vercel/next.js/pull/71860",
  },
  {
    label: "shadcn-ui/ui #5616",
    url: "https://github.com/shadcn-ui/ui/pull/5616",
  },
];

export function Reviewer() {
  const [url, setUrl] = useState("");
  const [token, setToken] = useState("");
  const [showToken, setShowToken] = useState(false);
  const [status, setStatus] = useState<Status>("idle");
  const [activities, setActivities] = useState<ActivityItem[]>([]);
  const [review, setReview] = useState<Review | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [activityOpen, setActivityOpen] = useState(true);
  const [elapsedMs, setElapsedMs] = useState(0);
  const startedAtRef = useRef<number | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  // Load saved token + last URL
  useEffect(() => {
    try {
      const t = localStorage.getItem(TOKEN_STORAGE_KEY);
      if (t) setToken(t);
      const u = localStorage.getItem(URL_STORAGE_KEY);
      if (u) setUrl(u);
    } catch {
      /* ignore */
    }
  }, []);

  // Tick elapsed time while running
  useEffect(() => {
    if (status !== "running") return;
    const id = setInterval(() => {
      if (startedAtRef.current) {
        setElapsedMs(Date.now() - startedAtRef.current);
      }
    }, 100);
    return () => clearInterval(id);
  }, [status]);

  const stop = useCallback(() => {
    abortRef.current?.abort();
    abortRef.current = null;
    setStatus("idle");
  }, []);

  const review_pr = useCallback(async () => {
    const cleanUrl = url.trim();
    if (!cleanUrl) return;
    if (status === "running") return;

    setStatus("running");
    setActivities([]);
    setReview(null);
    setError(null);
    setActivityOpen(true);
    startedAtRef.current = Date.now();
    setElapsedMs(0);

    try {
      localStorage.setItem(URL_STORAGE_KEY, cleanUrl);
      if (token) localStorage.setItem(TOKEN_STORAGE_KEY, token);
      else localStorage.removeItem(TOKEN_STORAGE_KEY);
    } catch {
      /* ignore */
    }

    const controller = new AbortController();
    abortRef.current = controller;

    try {
      const res = await fetch("/api/review", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          url: cleanUrl,
          github_token: token || undefined,
        }),
        signal: controller.signal,
      });
      if (!res.ok || !res.body) {
        const j = await res.json().catch(() => ({ error: `HTTP ${res.status}` }));
        throw new Error(j.error || `HTTP ${res.status}`);
      }

      await readSse(res.body, (e) => {
        if (e.type === "activity") {
          setActivities((prev) => upsertActivity(prev, e.id, e.activity));
        } else if (e.type === "review_done") {
          setReview(e.review);
          setStatus("done");
          setActivityOpen(false);
        } else if (e.type === "error") {
          setError(e.message);
          setStatus("error");
        } else if (e.type === "done") {
          // close-out; status set already
        } else if (e.type === "thought") {
          // (we currently don't surface raw thinking text; could in future)
        }
      });
    } catch (err) {
      if ((err as Error).name === "AbortError") {
        // user cancelled
      } else {
        setError(err instanceof Error ? err.message : String(err));
        setStatus("error");
      }
    } finally {
      abortRef.current = null;
    }
  }, [url, token, status]);

  const onSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    review_pr();
  };

  const reset = () => {
    stop();
    setStatus("idle");
    setActivities([]);
    setReview(null);
    setError(null);
  };

  const compact = status !== "idle" || review != null;

  return (
    <div className="min-h-screen bg-bg-base">
      <header className="border-b border-border-subtle bg-bg-panel/40 backdrop-blur sticky top-0 z-10">
        <div className="mx-auto max-w-3xl px-4 py-3 flex items-center gap-3">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-orange-500/15 border border-orange-500/30">
            <Sparkles className="h-4 w-4 text-orange-400" />
          </div>
          <div className="flex-1 min-w-0">
            <h1 className="text-sm font-semibold text-zinc-100">AI PR Reviewer</h1>
            <p className="text-xs text-zinc-500">
              Senior reviewer for any GitHub pull request
            </p>
          </div>
          <a
            href="https://github.com/remnkaa/pr-reviewer"
            target="_blank"
            rel="noreferrer noopener"
            className="text-xs text-zinc-500 hover:text-zinc-200 inline-flex items-center gap-1"
          >
            <Github className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Source</span>
          </a>
        </div>
      </header>

      <main className="mx-auto max-w-3xl px-4 py-6 space-y-5">
        {!compact && <Hero />}

        <form
          onSubmit={onSubmit}
          className="space-y-2.5 rounded-2xl border border-border-subtle bg-bg-card p-4"
        >
          <div className="flex items-center gap-3 rounded-lg border border-border-subtle bg-bg-deep px-3 py-2.5 focus-within:border-border-strong">
            <GitPullRequest className="h-4 w-4 text-zinc-500 shrink-0" />
            <input
              type="url"
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              placeholder="https://github.com/owner/repo/pull/123"
              required
              disabled={status === "running"}
              className="flex-1 bg-transparent text-sm text-zinc-100 placeholder:text-zinc-600 outline-none disabled:opacity-60"
            />
          </div>

          <details className="group">
            <summary className="cursor-pointer text-xs text-zinc-500 hover:text-zinc-300 inline-flex items-center gap-1.5 select-none">
              <Lock className="h-3 w-3" />
              <span>Private repo? Add a GitHub token</span>
            </summary>
            <div className="mt-2 flex items-center gap-3 rounded-lg border border-border-subtle bg-bg-deep px-3 py-2.5 focus-within:border-border-strong">
              <input
                type={showToken ? "text" : "password"}
                value={token}
                onChange={(e) => setToken(e.target.value)}
                placeholder="ghp_… (only read access needed; saved locally)"
                disabled={status === "running"}
                className="flex-1 bg-transparent text-sm text-zinc-100 placeholder:text-zinc-600 outline-none disabled:opacity-60 font-mono"
                autoComplete="off"
              />
              <button
                type="button"
                onClick={() => setShowToken((s) => !s)}
                className="text-zinc-500 hover:text-zinc-200"
                aria-label={showToken ? "Hide token" : "Show token"}
              >
                {showToken ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
              </button>
            </div>
          </details>

          <div className="flex items-center gap-2">
            {status === "running" ? (
              <button
                type="button"
                onClick={stop}
                className="flex items-center gap-2 rounded-lg bg-zinc-700 hover:bg-zinc-600 text-zinc-100 px-4 py-2 text-sm font-medium transition"
              >
                <Square className="h-3.5 w-3.5 fill-current" />
                Stop
              </button>
            ) : (
              <button
                type="submit"
                disabled={!url.trim()}
                className="flex items-center gap-2 rounded-lg bg-orange-500 hover:bg-orange-600 text-white px-4 py-2 text-sm font-semibold transition disabled:opacity-40 disabled:cursor-not-allowed"
              >
                <Sparkles className="h-3.5 w-3.5" />
                Review PR
              </button>
            )}
            {(review || status === "error") && (
              <button
                type="button"
                onClick={reset}
                className="text-xs text-zinc-500 hover:text-zinc-300 px-2 py-1"
              >
                Clear
              </button>
            )}
            <div className="flex-1" />
            {status === "running" && (
              <span className="text-xs text-zinc-500 inline-flex items-center gap-1.5">
                <span className="pulse-dot" />
                {(elapsedMs / 1000).toFixed(1)}s
              </span>
            )}
          </div>

          {!compact && (
            <div className="pt-2 flex flex-wrap items-center gap-1.5 text-xs">
              <span className="text-zinc-500">Try:</span>
              {SAMPLE_PRS.map((s) => (
                <button
                  key={s.url}
                  type="button"
                  onClick={() => setUrl(s.url)}
                  className="px-2 py-0.5 rounded-full border border-border-subtle bg-bg-base text-zinc-400 hover:text-zinc-100 hover:border-border-strong"
                >
                  {s.label}
                </button>
              ))}
            </div>
          )}
        </form>

        {error && (
          <div className="flex items-start gap-2 rounded-lg border border-red-900/40 bg-red-950/30 px-3 py-2.5 text-sm text-red-300 animate-fade-in">
            <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
            <div className="flex-1 break-words">{error}</div>
          </div>
        )}

        {activities.length > 0 && (
          <section className="rounded-2xl border border-border-subtle bg-bg-card overflow-hidden">
            <button
              type="button"
              onClick={() => setActivityOpen((o) => !o)}
              className="w-full flex items-center gap-2 px-4 py-2.5 text-left hover:bg-bg-hover/40 transition-colors"
            >
              {activityOpen ? (
                <ChevronDown className="h-3.5 w-3.5 text-zinc-500" />
              ) : (
                <ChevronRight className="h-3.5 w-3.5 text-zinc-500" />
              )}
              <span className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
                Activity
              </span>
              {status === "running" && (
                <Loader2 className="h-3 w-3 text-orange-400 animate-spin" />
              )}
              <span className="text-xs text-zinc-500 ml-auto">
                {activities.length} step{activities.length === 1 ? "" : "s"}
              </span>
            </button>
            {activityOpen && (
              <div className="px-4 pb-3 pt-1 border-t border-border-subtle">
                <ActivityFeed items={activities} />
              </div>
            )}
          </section>
        )}

        {review && <ReviewDisplay review={review} />}

        {compact && review?.findings && review.findings.length > 0 && (
          <PrLink url={url} />
        )}
      </main>
    </div>
  );
}

function Hero() {
  return (
    <div className="text-center pt-6 pb-2 animate-fade-in">
      <div className="inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-orange-500/15 border border-orange-500/30 mb-4">
        <Sparkles className="h-6 w-6 text-orange-400" />
      </div>
      <h2 className="text-2xl font-semibold text-zinc-100 mb-2">
        Review any GitHub PR with AI
      </h2>
      <p className="text-sm text-zinc-400 max-w-md mx-auto leading-relaxed">
        Paste a public PR URL and let a senior-level agent fetch the diff, read
        the relevant files, and give you a structured review with severity-tagged
        findings and concrete fixes.
      </p>
    </div>
  );
}

function PrLink({ url }: { url: string }) {
  return (
    <div className="text-center pt-2 pb-6">
      <a
        href={url}
        target="_blank"
        rel="noreferrer noopener"
        className="inline-flex items-center gap-1.5 text-xs text-zinc-500 hover:text-zinc-200"
      >
        <ExternalLink className="h-3 w-3" />
        Open PR on GitHub
      </a>
    </div>
  );
}

function upsertActivity(
  prev: ActivityItem[],
  id: string,
  activity: Activity
): ActivityItem[] {
  const idx = prev.findIndex((p) => p.id === id);
  if (idx === -1) return [...prev, { id, activity }];
  const next = [...prev];
  next[idx] = { id, activity };
  return next;
}

async function readSse(
  body: ReadableStream<Uint8Array>,
  onEvent: (e: StreamEvent) => void
) {
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    let idx;
    while ((idx = buffer.indexOf("\n\n")) !== -1) {
      const raw = buffer.slice(0, idx);
      buffer = buffer.slice(idx + 2);
      const line = raw.split("\n").find((l) => l.startsWith("data: "));
      if (!line) continue;
      try {
        onEvent(JSON.parse(line.slice(6)) as StreamEvent);
      } catch {
        /* skip */
      }
    }
  }
}
