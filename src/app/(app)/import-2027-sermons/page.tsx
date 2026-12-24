import { ImportButton } from "./import-button";

export const dynamic = "force-dynamic";

export default function ImportSermonSchedulePage() {
  return (
    <div>
      <div className="mb-4">
        <h2 className="text-lg font-bold">Import: Spring 2027 sermon schedule</h2>
        <p className="mt-0.5 text-sm text-text-muted">
          One-time import of the 16 Sundays from the printed &quot;Grace That Changes Us&quot;
          planning sheet (Dec 27, 2026 – Apr 11, 2027) into Sermon / Scripture / Note. Safe to
          click more than once — any date that already has a service logged is left untouched.
        </p>
      </div>
      <ImportButton />
    </div>
  );
}
