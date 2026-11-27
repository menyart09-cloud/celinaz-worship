"use client";

// Deliberately as simple as possible: no standalone-mode detection, no
// scripted window.open/autoprint chain. That cleverness depends on exactly
// how each phone or desktop has this app installed (home screen vs. a
// regular browser tab) — something neither this code nor the person
// reporting a broken Print button can reliably tell, and across real
// devices it turned out not to work at all. A plain window.print() is the
// one thing proven to work; the link below is a real, user-driven tap
// (not a scripted navigation), the one reliable way to step out of a
// chromeless installed-app view into a normal browser tab for anyone the
// button alone doesn't reach there.
export function PrintButton({ date }: { date: string }) {
  return (
    <div className="flex flex-col items-end gap-1">
      <button
        type="button"
        onClick={() => window.print()}
        className="rounded-lg border border-accent bg-accent px-3 py-1.5 text-sm font-semibold text-white hover:bg-accent-strong"
      >
        🖨 Print
      </button>
      <a
        href={`/team/order-of-service?date=${encodeURIComponent(date)}`}
        target="_blank"
        rel="noopener"
        className="text-xs font-semibold text-text-muted underline decoration-dotted underline-offset-2"
      >
        Didn&rsquo;t work? Open in browser
      </a>
    </div>
  );
}
