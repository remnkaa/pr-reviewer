"use client";

import { useMemo, useState } from "react";
import {
  CheckCircle2,
  AlertTriangle,
  XOctagon,
  MessageSquare,
  ListFilter,
  TestTube2,
  GitFork,
} from "lucide-react";
import type { Review, Severity, Category } from "@/lib/types";
import { FindingCard } from "./FindingCard";

const VERDICT_META: Record<
  Review["verdict"],
  {
    label: string;
    color: string;
    bg: string;
    border: string;
    Icon: React.ComponentType<{ className?: string }>;
  }
> = {
  approve: {
    label: "Approve",
    color: "text-emerald-300",
    bg: "bg-emerald-950/40",
    border: "border-emerald-900/50",
    Icon: CheckCircle2,
  },
  approve_with_comments: {
    label: "Approve with comments",
    color: "text-blue-300",
    bg: "bg-blue-950/40",
    border: "border-blue-900/50",
    Icon: MessageSquare,
  },
  request_changes: {
    label: "Request changes",
    color: "text-orange-300",
    bg: "bg-orange-950/40",
    border: "border-orange-900/50",
    Icon: AlertTriangle,
  },
  block: {
    label: "Block",
    color: "text-red-300",
    bg: "bg-red-950/40",
    border: "border-red-900/50",
    Icon: XOctagon,
  },
};

const SEV_ORDER: Record<Severity, number> = {
  critical: 0,
  high: 1,
  medium: 2,
  low: 3,
  nit: 4,
};

const SEV_DOT: Record<Severity, string> = {
  critical: "bg-red-500",
  high: "bg-orange-500",
  medium: "bg-yellow-500",
  low: "bg-blue-500",
  nit: "bg-zinc-500",
};

export function ReviewDisplay({ review }: { review: Review }) {
  const v = VERDICT_META[review.verdict] || VERDICT_META.approve_with_comments;
  const VIcon = v.Icon;

  const [filterSev, setFilterSev] = useState<Severity | "all">("all");
  const [filterCat, setFilterCat] = useState<Category | "all">("all");

  const sortedFindings = useMemo(
    () =>
      [...review.findings].sort(
        (a, b) => SEV_ORDER[a.severity] - SEV_ORDER[b.severity]
      ),
    [review.findings]
  );

  const sevCounts = useMemo(() => {
    const c: Record<Severity, number> = {
      critical: 0,
      high: 0,
      medium: 0,
      low: 0,
      nit: 0,
    };
    for (const f of review.findings) c[f.severity]++;
    return c;
  }, [review.findings]);

  const filtered = sortedFindings.filter(
    (f) =>
      (filterSev === "all" || f.severity === filterSev) &&
      (filterCat === "all" || f.category === filterCat)
  );

  const cats: Category[] = ["security", "bug", "performance", "test", "design", "style", "docs"];

  return (
    <div className="space-y-4 animate-fade-in">
      <div className={`rounded-xl border ${v.border} ${v.bg} p-5`}>
        <div className="flex items-start gap-3">
          <div className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-lg ${v.bg} ${v.border} border`}>
            <VIcon className={`h-5 w-5 ${v.color}`} />
          </div>
          <div className="flex-1 min-w-0">
            <div className={`text-xs font-bold uppercase tracking-wider ${v.color} mb-1`}>
              {v.label}
            </div>
            <p className="text-sm text-zinc-100 leading-relaxed">{review.summary}</p>
          </div>
        </div>

        <div className="mt-4 flex flex-wrap gap-3 text-xs text-zinc-400">
          <Stat label="Files reviewed" value={String(review.files_reviewed)} />
          {review.findings.length > 0 && (
            <Stat label="Findings" value={String(review.findings.length)} />
          )}
          {review.missing_tests && (
            <Badge color="bg-yellow-950/50 text-yellow-300 border-yellow-900/50" Icon={TestTube2}>
              Missing tests
            </Badge>
          )}
          {review.breaking_changes && (
            <Badge color="bg-red-950/50 text-red-300 border-red-900/50" Icon={GitFork}>
              Breaking changes
            </Badge>
          )}
        </div>

        {review.findings.length > 0 && (
          <div className="mt-4 flex flex-wrap items-center gap-1.5 text-[11px]">
            {(["critical", "high", "medium", "low", "nit"] as const).map((s) =>
              sevCounts[s] > 0 ? (
                <span
                  key={s}
                  className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full border border-white/5 bg-white/5"
                >
                  <span className={`h-1.5 w-1.5 rounded-full ${SEV_DOT[s]}`} />
                  <span className="capitalize text-zinc-300">{s}</span>
                  <span className="text-zinc-500">{sevCounts[s]}</span>
                </span>
              ) : null
            )}
          </div>
        )}
      </div>

      {review.findings.length > 0 && (
        <>
          <div className="flex items-center gap-3 text-xs">
            <ListFilter className="h-3.5 w-3.5 text-zinc-500" />
            <FilterPill
              active={filterSev === "all"}
              onClick={() => setFilterSev("all")}
            >
              all
            </FilterPill>
            {(["critical", "high", "medium", "low", "nit"] as const).map(
              (s) =>
                sevCounts[s] > 0 && (
                  <FilterPill
                    key={s}
                    active={filterSev === s}
                    onClick={() => setFilterSev(s)}
                  >
                    {s}
                  </FilterPill>
                )
            )}
            <span className="text-zinc-700">·</span>
            <FilterPill
              active={filterCat === "all"}
              onClick={() => setFilterCat("all")}
            >
              all cats
            </FilterPill>
            {cats.map((c) =>
              review.findings.some((f) => f.category === c) ? (
                <FilterPill
                  key={c}
                  active={filterCat === c}
                  onClick={() => setFilterCat(c)}
                >
                  {c}
                </FilterPill>
              ) : null
            )}
          </div>

          <div className="space-y-2">
            {filtered.map((f, i) => (
              <FindingCard
                key={`${f.file}-${f.title}-${i}`}
                finding={f}
                defaultOpen={i === 0 && f.severity !== "nit"}
              />
            ))}
            {filtered.length === 0 && (
              <div className="text-sm text-zinc-500 text-center py-6">
                No findings match this filter.
              </div>
            )}
          </div>
        </>
      )}

      {review.findings.length === 0 && (
        <div className="rounded-xl border border-emerald-900/30 bg-emerald-950/20 px-4 py-6 text-center text-sm text-emerald-300">
          No findings — this PR looks clean.
        </div>
      )}
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-baseline gap-1.5">
      <span className="text-zinc-500 uppercase tracking-wider text-[10px] font-semibold">
        {label}
      </span>
      <span className="text-zinc-200 text-sm font-semibold">{value}</span>
    </div>
  );
}

function Badge({
  children,
  color,
  Icon,
}: {
  children: React.ReactNode;
  color: string;
  Icon: React.ComponentType<{ className?: string }>;
}) {
  return (
    <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border ${color}`}>
      <Icon className="h-3 w-3" />
      <span className="font-medium">{children}</span>
    </span>
  );
}

function FilterPill({
  children,
  active,
  onClick,
}: {
  children: React.ReactNode;
  active: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={
        "px-2.5 py-1 rounded-full border transition-colors capitalize " +
        (active
          ? "bg-orange-500/15 border-orange-500/40 text-orange-300"
          : "bg-bg-card border-border-subtle text-zinc-400 hover:border-border-strong hover:text-zinc-200")
      }
    >
      {children}
    </button>
  );
}
