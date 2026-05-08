"use client";

import { useState } from "react";
import {
  AlertOctagon,
  AlertTriangle,
  Info,
  Sparkles,
  Bug,
  Shield,
  Zap,
  Paintbrush,
  TestTube,
  FileText,
  Layout,
  ChevronDown,
  ChevronRight,
} from "lucide-react";
import type { Finding, Severity, Category } from "@/lib/types";
import { DiffViewer } from "./DiffViewer";

const SEV_META: Record<
  Severity,
  { label: string; color: string; bg: string; border: string; Icon: React.ComponentType<{ className?: string }> }
> = {
  critical: { label: "Critical", color: "text-red-300", bg: "bg-red-950/40", border: "border-red-900/50", Icon: AlertOctagon },
  high: { label: "High", color: "text-orange-300", bg: "bg-orange-950/40", border: "border-orange-900/50", Icon: AlertTriangle },
  medium: { label: "Medium", color: "text-yellow-300", bg: "bg-yellow-950/40", border: "border-yellow-900/50", Icon: AlertTriangle },
  low: { label: "Low", color: "text-blue-300", bg: "bg-blue-950/40", border: "border-blue-900/50", Icon: Info },
  nit: { label: "Nit", color: "text-zinc-400", bg: "bg-zinc-900/60", border: "border-zinc-800", Icon: Sparkles },
};

const CAT_ICON: Record<Category, React.ComponentType<{ className?: string }>> = {
  security: Shield,
  bug: Bug,
  performance: Zap,
  style: Paintbrush,
  test: TestTube,
  docs: FileText,
  design: Layout,
};

export function FindingCard({ finding, defaultOpen }: { finding: Finding; defaultOpen?: boolean }) {
  const [open, setOpen] = useState(defaultOpen ?? false);
  const sev = SEV_META[finding.severity] || SEV_META.low;
  const CatIcon = CAT_ICON[finding.category] || Info;
  const SevIcon = sev.Icon;

  const lineRange =
    finding.line_start && finding.line_end && finding.line_start !== finding.line_end
      ? `:${finding.line_start}-${finding.line_end}`
      : finding.line_start
      ? `:${finding.line_start}`
      : "";

  return (
    <div className={`rounded-xl border ${sev.border} ${sev.bg} overflow-hidden animate-slide-up`}>
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className="w-full flex items-start gap-3 px-4 py-3 hover:bg-white/[0.02] transition-colors text-left"
      >
        <div className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-md ${sev.bg} ${sev.border} border`}>
          <SevIcon className={`h-3.5 w-3.5 ${sev.color}`} />
        </div>
        <div className="flex-1 min-w-0">
          <div className="flex items-center flex-wrap gap-2 mb-1">
            <span className={`text-[10px] font-bold uppercase tracking-wider ${sev.color}`}>
              {sev.label}
            </span>
            <span className="inline-flex items-center gap-1 text-[10px] uppercase tracking-wider text-zinc-500 font-semibold">
              <CatIcon className="h-3 w-3" />
              {finding.category}
            </span>
          </div>
          <div className="text-sm font-medium text-zinc-100 leading-snug">{finding.title}</div>
          <div className="text-xs text-zinc-500 font-mono mt-1 truncate">
            {finding.file}
            {lineRange}
          </div>
        </div>
        {open ? (
          <ChevronDown className="h-4 w-4 text-zinc-500 shrink-0 mt-1" />
        ) : (
          <ChevronRight className="h-4 w-4 text-zinc-500 shrink-0 mt-1" />
        )}
      </button>

      {open && (
        <div className="px-4 pb-4 pt-1 space-y-3 border-t border-white/5">
          <Section label="Problem">
            <p className="text-sm text-zinc-200 leading-relaxed">{finding.problem}</p>
          </Section>
          <Section label="Suggestion">
            <p className="text-sm text-zinc-200 leading-relaxed">{finding.suggestion}</p>
            {(finding.code_before || finding.code_after) && (
              <DiffViewer before={finding.code_before} after={finding.code_after} />
            )}
          </Section>
        </div>
      )}
    </div>
  );
}

function Section({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <div className="text-[10px] uppercase tracking-wider text-zinc-500 mb-1.5 font-semibold">
        {label}
      </div>
      {children}
    </div>
  );
}
