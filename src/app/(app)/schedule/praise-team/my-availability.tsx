"use client";

import { useMemo, useState, useTransition } from "react";
import { allPraiseTeamUnavailable, type PraiseTeamDateRow } from "@/lib/praise-team/helpers";
import { setMyPraiseTeamAvailabilityAction } from "@/lib/praise-team/actions";
import { todayIso } from "@/lib/dates";

// The admin's own "I can help" / "I'm unavailable" — signing into /team
// separately just to flag that isn't realistic, so this gets a quick row
// right here instead of the full calendar the team's own view has.
export function MyAvailability({ dates, myRosterId }: { dates: PraiseTeamDateRow[]; myRosterId: string | null }) {
  const today = todayIso();
  const initialId = useMemo(() => {
    const upcoming = dates.find((d) => d.date >= today);
    return (upcoming ?? dates[dates.length - 1])?.id;
  }, [dates, today]);
  const [selectedId, setSelectedId] = useState(initialId);
  const [pending, startTransition] = useTransition();

  if (dates.length === 0) return null;

  const selected = dates.find((d) => d.id === selectedId) ?? dates[0];
  const iAmAvailable = myRosterId !== null && selected.available.some((a) => a.rosterId === myRosterId);
  const iAmAway = myRosterId !== null && allPraiseTeamUnavailable(selected).some((a) => a.rosterId === myRosterId);

  function setAvailability(kind: "available" | "unavailable") {
    startTransition(async () => {
      await setMyPraiseTeamAvailabilityAction(selected.id, kind);
    });
  }

  return (
    <div className="mt-3 flex flex-wrap items-center gap-2 rounded-xl border border-border bg-surface px-3 py-2.5">
      <span className="text-sm font-bold text-text-muted">Your availability:</span>
      <select
        value={selected.id}
        onChange={(e) => setSelectedId(e.target.value)}
        className="rounded-lg border border-border-strong bg-surface px-2 py-1.5 font-mono-tab text-sm font-bold text-accent-strong"
      >
        {dates.map((d) => (
          <option key={d.id} value={d.id}>
            {d.mdy}
          </option>
        ))}
      </select>
      <button
        type="button"
        disabled={pending}
        onClick={() => setAvailability("available")}
        className={
          "rounded-full border px-3 py-1.5 text-sm font-bold " +
          (iAmAvailable ? "border-good bg-good text-white" : "border-border-strong bg-surface text-text-muted")
        }
      >
        {iAmAvailable ? "✓ I can help" : "I can help"}
      </button>
      <button
        type="button"
        disabled={pending}
        onClick={() => setAvailability("unavailable")}
        className={
          "rounded-full border px-3 py-1.5 text-sm font-bold " +
          (iAmAway ? "border-declined bg-declined text-white" : "border-border-strong bg-surface text-text-muted")
        }
      >
        {iAmAway ? "✓ I'm unavailable" : "I'm unavailable"}
      </button>
    </div>
  );
}
