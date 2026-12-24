"use client";

import { useState, useTransition } from "react";
import { importSermonScheduleAction, type ImportResult } from "./actions";

export function ImportButton() {
  const [result, setResult] = useState<ImportResult>(null);
  const [pending, startTransition] = useTransition();

  return (
    <div>
      <button
        type="button"
        disabled={pending}
        onClick={() => startTransition(async () => setResult(await importSermonScheduleAction()))}
        className="rounded-lg border border-accent bg-accent px-4 py-2 text-sm font-semibold text-white hover:bg-accent-strong disabled:opacity-60"
      >
        {pending ? "Importing…" : "Import the 16 Sundays"}
      </button>

      {result && (
        <div className="mt-4 space-y-2 text-sm">
          {result.imported.length > 0 && (
            <p>
              <span className="font-semibold text-emerald-700">Added:</span>{" "}
              {result.imported.join(", ")}
            </p>
          )}
          {result.skipped.length > 0 && (
            <p>
              <span className="font-semibold text-text-muted">
                Already had a service logged, left untouched:
              </span>{" "}
              {result.skipped.join(", ")}
            </p>
          )}
        </div>
      )}
    </div>
  );
}
