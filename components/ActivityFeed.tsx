"use client";

import {
  CheckCircle2,
  Loader2,
  GitPullRequest,
  FileText,
  FileSearch,
  Files,
} from "lucide-react";
import type { Activity } from "@/lib/types";

interface ActivityItem {
  id: string;
  activity: Activity;
}

export function ActivityFeed({ items }: { items: ActivityItem[] }) {
  if (items.length === 0) return null;
  return (
    <div className="space-y-1.5">
      {items.map((item) => (
        <ActivityRow key={item.id} item={item} />
      ))}
    </div>
  );
}

function ActivityRow({ item }: { item: ActivityItem }) {
  const a = item.activity;
  const running = a.status === "running";
  return (
    <div className="flex items-center gap-3 text-sm py-1.5 animate-fade-in">
      <div className="flex h-6 w-6 shrink-0 items-center justify-center">
        {running ? (
          <Loader2 className="h-3.5 w-3.5 text-orange-400 animate-spin" />
        ) : (
          <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500/80" />
        )}
      </div>
      <div className="flex-1 min-w-0">{renderActivity(a)}</div>
    </div>
  );
}

function renderActivity(a: Activity) {
  switch (a.kind) {
    case "metadata":
      if (a.status === "running") {
        return <span className="text-zinc-400">Fetching PR metadata…</span>;
      }
      return (
        <div className="flex items-center gap-2 text-zinc-300">
          <GitPullRequest className="h-3.5 w-3.5 text-zinc-500" />
          <span className="font-medium truncate">
            {a.pr?.title || `PR #${a.pr?.number}`}
          </span>
          {a.pr?.changed_files != null && (
            <span className="text-xs text-zinc-500 shrink-0">
              {a.pr.changed_files} files · +{a.pr.additions} −{a.pr.deletions}
            </span>
          )}
        </div>
      );
    case "files":
      if (a.status === "running") {
        return <span className="text-zinc-400">Fetching changed files…</span>;
      }
      return (
        <div className="flex items-center gap-2 text-zinc-300">
          <Files className="h-3.5 w-3.5 text-zinc-500" />
          <span>Loaded {a.count} file{a.count === 1 ? "" : "s"}</span>
        </div>
      );
    case "read_file":
      if (a.status === "running") {
        return (
          <div className="flex items-center gap-2 text-zinc-400">
            <FileSearch className="h-3.5 w-3.5 text-zinc-500" />
            <span>Reading <span className="font-mono text-zinc-300">{a.path}</span>…</span>
          </div>
        );
      }
      return (
        <div className="flex items-center gap-2 text-zinc-300">
          <FileText className="h-3.5 w-3.5 text-zinc-500" />
          <span>Read <span className="font-mono">{a.path}</span></span>
          {a.lines != null && (
            <span className="text-xs text-zinc-500 shrink-0">{a.lines} lines</span>
          )}
        </div>
      );
    case "thinking":
      return <span className="text-zinc-400 italic">{a.text || "Analyzing…"}</span>;
    case "review":
      return <span className="text-zinc-400">Composing review…</span>;
  }
}
