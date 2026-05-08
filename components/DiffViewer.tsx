"use client";

export function DiffViewer({ before, after }: { before?: string; after?: string }) {
  if (!before && !after) return null;
  return (
    <div className="diff-block my-2">
      {before && (
        <pre className="diff-line diff-line-meta py-1">
          - current
        </pre>
      )}
      {before?.split("\n").map((line, i) => (
        <pre key={"b" + i} className="diff-line diff-line-del">
          - {line}
        </pre>
      ))}
      {after && (
        <pre className="diff-line diff-line-meta py-1">
          + suggested
        </pre>
      )}
      {after?.split("\n").map((line, i) => (
        <pre key={"a" + i} className="diff-line diff-line-add">
          + {line}
        </pre>
      ))}
    </div>
  );
}
