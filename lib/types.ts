export type Severity = "critical" | "high" | "medium" | "low" | "nit";

export type Category =
  | "security"
  | "bug"
  | "performance"
  | "style"
  | "test"
  | "docs"
  | "design";

export type Verdict =
  | "approve"
  | "approve_with_comments"
  | "request_changes"
  | "block";

export interface Finding {
  severity: Severity;
  category: Category;
  title: string;
  file: string;
  line_start?: number;
  line_end?: number;
  problem: string;
  suggestion: string;
  code_before?: string;
  code_after?: string;
}

export interface Review {
  verdict: Verdict;
  summary: string;
  findings: Finding[];
  files_reviewed: number;
  missing_tests?: boolean;
  breaking_changes?: boolean;
}

export interface PrInfo {
  owner: string;
  repo: string;
  number: number;
  title?: string;
  description?: string;
  base_sha?: string;
  head_sha?: string;
  base_ref?: string;
  head_ref?: string;
  author?: string;
  state?: string;
  changed_files?: number;
  additions?: number;
  deletions?: number;
}

export type Activity =
  | { kind: "metadata"; status: "running" | "done"; pr?: PrInfo }
  | { kind: "files"; status: "running" | "done"; count?: number; files?: string[] }
  | { kind: "read_file"; status: "running" | "done"; path: string; lines?: number }
  | { kind: "thinking"; status: "running" | "done"; text?: string }
  | { kind: "review"; status: "running" | "done" };

export type StreamEvent =
  | { type: "activity"; id: string; activity: Activity }
  | { type: "thought"; delta: string }
  | { type: "review_done"; review: Review }
  | { type: "error"; message: string }
  | { type: "done" };
