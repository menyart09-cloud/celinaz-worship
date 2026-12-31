"use client";

import { Fragment, useMemo, useState, useSyncExternalStore } from "react";
import { ServiceRow } from "./service-row";
import { monthsAgoIso } from "@/lib/dates";
import type { ServiceWithSongs } from "@/lib/queries";

function monthKey(date: string) {
  return date.slice(0, 7); // "2026-11"
}

function monthLabel(key: string) {
  const [y, m] = key.split("-").map(Number);
  return new Date(y, m - 1, 1).toLocaleDateString("en-US", { month: "long", year: "numeric" });
}

// Services are already date-sorted going in, so consecutive same-month rows
// always land in one group — no need to sort by month separately.
function groupByMonth(sorted: ServiceWithSongs[]) {
  const groups: { key: string; label: string; services: ServiceWithSongs[] }[] = [];
  for (const service of sorted) {
    const key = monthKey(service.date);
    const last = groups[groups.length - 1];
    if (last && last.key === key) last.services.push(service);
    else groups.push({ key, label: monthLabel(key), services: [service] });
  }
  return groups;
}

// Which months are open is a per-viewer convenience, not real data — so it
// belongs in the browser, not the database. Without this, every reload
// reset back to "only the newest month open," which looked from the
// outside like the list was collapsing itself back up on its own.
//
// A plain useState seeded from localStorage in an effect doesn't work
// cleanly here: writing to storage is the thing that's supposed to make
// the UI update, but a same-tab localStorage write fires no event, so
// nothing would ever notice. useSyncExternalStore (same pattern NavPills
// already uses for sessionStorage) solves both problems: its server
// snapshot stays null so hydration never mismatches, and the listener set
// below gives it something to resubscribe to the instant a toggle writes.
const OPEN_MONTHS_STORAGE_KEY = "celinaz-service-log-open-months";
const openMonthsListeners = new Set<() => void>();

function subscribeOpenMonths(listener: () => void) {
  openMonthsListeners.add(listener);
  return () => openMonthsListeners.delete(listener);
}

function getStoredOpenMonths() {
  try {
    return localStorage.getItem(OPEN_MONTHS_STORAGE_KEY);
  } catch {
    return null;
  }
}

function getServerOpenMonths() {
  return null;
}

function writeOpenMonths(keys: Set<string>) {
  try {
    localStorage.setItem(OPEN_MONTHS_STORAGE_KEY, JSON.stringify(Array.from(keys)));
  } catch {
    // Private browsing, blocked storage — losing the saved state is fine,
    // breaking the page isn't.
  }
  openMonthsListeners.forEach((listener) => listener());
}

export function ServiceLogList({
  servicesList,
  knownHeaders,
}: {
  servicesList: ServiceWithSongs[];
  knownHeaders: string[];
}) {
  const [sortDir, setSortDir] = useState<1 | -1>(-1);

  const sorted = useMemo(
    () =>
      servicesList
        .slice()
        .sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0) * sortDir),
    [servicesList, sortDir],
  );

  const groups = useMemo(() => groupByMonth(sorted), [sorted]);

  // The current real-world month and the 4 before it — anchored to today,
  // not to whatever the data's own latest row happens to be. Services for
  // upcoming Sundays get created ahead of time, so "the 5 most recent
  // months with data" could mean months that haven't happened yet; this
  // never includes a month before it's actually underway.
  const recentFiveKeys = useMemo(() => [0, 1, 2, 3, 4].map((i) => monthKey(monthsAgoIso(i))), []);

  const storedRaw = useSyncExternalStore(subscribeOpenMonths, getStoredOpenMonths, getServerOpenMonths);

  // Only the newest month starts open; everything else starts collapsed —
  // that default only applies the very first time, before anything's ever
  // been saved. Once a visitor has toggled anything, their own choice wins.
  const openKeys = useMemo(() => {
    if (storedRaw) {
      try {
        const saved = JSON.parse(storedRaw);
        if (Array.isArray(saved)) return new Set<string>(saved);
      } catch {
        // Corrupted JSON — fall through to the default below.
      }
    }
    return new Set(recentFiveKeys.slice(0, 1));
  }, [storedRaw, recentFiveKeys]);

  function toggle(key: string) {
    const next = new Set(openKeys);
    if (next.has(key)) next.delete(key);
    else next.add(key);
    writeOpenMonths(next);
  }

  const allFiveOpen = recentFiveKeys.length > 0 && recentFiveKeys.every((k) => openKeys.has(k));

  function togglePastFive() {
    const next = new Set(openKeys);
    if (allFiveOpen) recentFiveKeys.forEach((k) => next.delete(k));
    else recentFiveKeys.forEach((k) => next.add(k));
    writeOpenMonths(next);
  }

  return (
    <div>
      {/* Shared across every row below (by id, via each input's list=) rather
          than one per row — a <datalist> only needs to exist once on the
          page, and an id repeated per service would be invalid HTML. Just
          suggestions: ServiceRow's input still takes free text for anything
          not in this list, such as a destination too new to be "known" yet. */}
      <datalist id="known-oos-headers">
        {knownHeaders.map((h) => (
          <option key={h} value={h} />
        ))}
      </datalist>
      {/* Mobile: a stacked card per service has no columns to label, so the
          grid header below is desktop-only — this is just the sort toggle. */}
      <button
        type="button"
        onClick={() => setSortDir((d) => (d === 1 ? -1 : 1))}
        className="mb-2 flex items-center gap-1 rounded-full border border-border-strong bg-surface px-3 py-1.5 text-xs font-bold tracking-wide text-text-muted uppercase md:hidden"
      >
        Date
        <span className={sortDir === 1 ? "text-accent" : "text-accent rotate-180"}>▲</span>
      </button>

      {recentFiveKeys.length > 0 && (
        <button
          type="button"
          onClick={togglePastFive}
          className="mb-2 flex items-center gap-1 rounded-full border border-border-strong bg-surface px-3 py-1.5 text-xs font-bold tracking-wide text-text-muted uppercase hover:bg-surface-alt"
        >
          {allFiveOpen ? "Collapse" : "Expand"} past 5 months
        </button>
      )}

      <div
        className="sticky z-20 hidden grid-cols-[180px_100px_minmax(0,1.15fr)_minmax(0,1.5fr)] rounded-t-lg border border-border bg-surface-sunk text-xs font-bold tracking-wide text-text-muted uppercase md:grid"
        style={{ top: "var(--app-header-height, 92px)" }}
      >
        <div className="p-2.5">My notes</div>
        <button
          type="button"
          onClick={() => setSortDir((d) => (d === 1 ? -1 : 1))}
          className="flex items-center gap-1 border-l border-border p-2.5 text-left hover:bg-surface-alt"
        >
          Date
          <span className={sortDir === 1 ? "text-accent" : "text-accent rotate-180"}>▲</span>
        </button>
        <div className="border-l border-border p-2.5">Sermon &amp; Scripture</div>
        <div className="border-l border-border p-2.5">Setlist</div>
      </div>

      <div className="overflow-hidden rounded-lg border border-border md:rounded-t-none md:border-t-0">
        {groups.map((group) => {
          const open = openKeys.has(group.key);
          const chronological = group.services.slice().sort((a, b) => (a.date < b.date ? -1 : 1));
          const withNotes = chronological.filter((s) => s.personalNote);

          return (
            <Fragment key={group.key}>
              <button
                type="button"
                onClick={() => toggle(group.key)}
                className="flex w-full flex-col gap-1 border-t border-border bg-surface-sunk text-left first:border-t-0 hover:bg-surface-alt md:grid md:grid-cols-[180px_minmax(0,1fr)] md:items-stretch md:gap-0"
              >
                <div
                  className={
                    "px-3 pt-2.5 text-xs text-text-muted md:border-r md:border-border md:p-2.5 " +
                    (withNotes.length === 0 ? "hidden md:block" : "")
                  }
                >
                  {withNotes.length === 0 ? (
                    <span className="text-text-faint">—</span>
                  ) : (
                    <div className="flex flex-col gap-1">
                      {withNotes.slice(0, 2).map((s) => (
                        <div key={s.id} className="flex min-w-0 items-start gap-1">
                          <span className="flex-none">✎</span>
                          <span className="min-w-0 truncate">{s.personalNote}</span>
                        </div>
                      ))}
                      {withNotes.length > 2 && (
                        <span className="text-text-faint">+{withNotes.length - 2} more</span>
                      )}
                    </div>
                  )}
                </div>
                <div className="flex flex-col gap-1 px-3 pb-2.5 md:p-2.5">
                  <div className="flex items-center gap-2 text-sm font-bold">
                    <span className={"text-accent transition-transform " + (open ? "rotate-90" : "")}>▸</span>
                    {group.label}
                    <span className="font-normal text-text-faint">
                      ({group.services.length} {group.services.length === 1 ? "service" : "services"})
                    </span>
                  </div>
                  {!open && (
                    <p className="truncate pl-5 text-xs text-text-muted">
                      {chronological.map((s) => s.sermon || "—").join(" · ")}
                    </p>
                  )}
                </div>
              </button>
              {open && group.services.map((service) => <ServiceRow key={service.id} service={service} />)}
            </Fragment>
          );
        })}
      </div>
    </div>
  );
}
