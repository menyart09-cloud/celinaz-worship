"use client";

import { Fragment, useCallback, useEffect, useRef, useState, useSyncExternalStore, useTransition } from "react";
import { flushSync } from "react-dom";
import jsPDF from "jspdf";
import { useRouter, useSearchParams } from "next/navigation";
import type { OosItemWithSongs, SongLibraryRow } from "@/lib/queries";
import { isoToMdy } from "@/lib/dates";
import { SongPickerButton } from "./song-picker";
import { HymnBadge } from "../_components/song-chip";
import {
  addItemAction,
  removeItemAction,
  moveItemAction,
  updateItemFieldAction,
  removeSongFromItemAction,
  moveSongToItemAction,
  updateSongNoteAction,
  addAssigneeNameAction,
  removeAssigneeNameAction,
  copyFromLastWeekAction,
  pullSongsFromLogAction,
  setOosVisibleToTeamAction,
} from "./actions";
import { registerFlusher } from "./pending-saves";

type Field = "label" | "assignee" | "detail" | "notes";

function noopSubscribe() {
  return () => {};
}

// File-sharing via the Web Share API is a narrower, newer capability than
// text-sharing, so the "Share" option in the PDF menu only appears where
// it'll actually work — no dead button. navigator isn't available during
// SSR, so this reads as a client-only external value (useSyncExternalStore),
// same pattern NavPills already uses for sessionStorage.
function getCanShareFiles() {
  try {
    const probe = new File([""], "probe.pdf", { type: "application/pdf" });
    return Boolean(navigator.canShare?.({ files: [probe] }));
  } catch {
    return false;
  }
}

function getServerCanShareFiles() {
  return false;
}

export function OosEditor({
  date,
  items,
  assigneeNames,
  library,
  hasMatchingService,
  visibleToTeam,
}: {
  date: string;
  items: OosItemWithSongs[];
  assigneeNames: string[];
  library: SongLibraryRow[];
  hasMatchingService: boolean;
  visibleToTeam: boolean;
}) {
  const [pending, startTransition] = useTransition();
  const [visPending, startVisTransition] = useTransition();
  const [previewing, setPreviewing] = useState(false);
  const [justCopied, setJustCopied] = useState(false);
  const [pdfMenuOpen, setPdfMenuOpen] = useState(false);
  const [pdfBlob, setPdfBlob] = useState<Blob | null>(null);
  const [pdfGenerating, setPdfGenerating] = useState(false);
  const canShareFiles = useSyncExternalStore(noopSubscribe, getCanShareFiles, getServerCanShareFiles);
  const pdfMenuRef = useRef<HTMLDivElement>(null);
  const router = useRouter();
  const searchParams = useSearchParams();

  useEffect(() => {
    if (!pdfMenuOpen) return;
    function onDocClick(e: MouseEvent) {
      if (pdfMenuRef.current?.contains(e.target as Node)) return;
      setPdfMenuOpen(false);
    }
    document.addEventListener("mousedown", onDocClick);
    return () => document.removeEventListener("mousedown", onDocClick);
  }, [pdfMenuOpen]);

  function addItem(afterItemId: string | null) {
    startTransition(() => addItemAction(date, afterItemId));
  }

  // On iOS, a home-screen-installed app runs with no Safari chrome, and
  // window.print() silently no-ops there — there's no browser UI left to host
  // the print sheet. handlePrint detects that and instead reopens this page
  // in an actual Safari tab (window.open reliably escapes standalone mode),
  // with ?autoprint=1 so the effect below fires the print dialog once it
  // loads there.
  useEffect(() => {
    if (searchParams.get("autoprint") !== "1") return;
    window.print();
    router.replace(`/order-of-service?date=${encodeURIComponent(date)}`, { scroll: false });
  }, [searchParams, date, router]);

  function handlePrint() {
    const isStandalone =
      window.matchMedia("(display-mode: standalone)").matches ||
      (window.navigator as unknown as { standalone?: boolean }).standalone === true;
    if (isStandalone) {
      window.open(`/order-of-service?date=${encodeURIComponent(date)}&autoprint=1`, "_blank");
    } else {
      window.print();
    }
  }

  async function copyToClipboard(text: string) {
    try {
      await navigator.clipboard.writeText(text);
      setJustCopied(true);
      setTimeout(() => setJustCopied(false), 1500);
    } catch {
      // Nothing more we can do if the clipboard write itself is denied
      // (permissions, non-secure context) — the share attempt already failed
      // or never applied, so this is the last resort either way.
    }
  }

  // navigator.share hands the text to the OS's own share sheet (Messages,
  // Mail, AirDrop…) so there's nothing left to pick and paste — but it's not
  // supported everywhere (Windows has no native share target for it), so
  // browsers without it fall back to just copying the text instead.
  async function handleShare() {
    const text = buildSongsShareText(date, items);
    if (typeof navigator.share === "function") {
      try {
        await navigator.share({ text });
      } catch (err) {
        // AbortError just means the user closed the share sheet without
        // picking anything — not a failure worth falling back for.
        if ((err as Error)?.name !== "AbortError") await copyToClipboard(text);
      }
    } else {
      await copyToClipboard(text);
    }
  }

  function pdfFileName() {
    return `order-of-service-${date}.pdf`;
  }

  async function handleCreatePdf() {
    setPdfGenerating(true);
    try {
      setPdfBlob(await buildOrderOfServicePdf(date, items));
      setPdfMenuOpen(true);
    } finally {
      setPdfGenerating(false);
    }
  }

  function handleDownloadPdf() {
    if (!pdfBlob) return;
    const url = URL.createObjectURL(pdfBlob);
    const a = document.createElement("a");
    a.href = url;
    a.download = pdfFileName();
    a.click();
    URL.revokeObjectURL(url);
    setPdfMenuOpen(false);
  }

  async function handleSharePdf() {
    if (!pdfBlob) return;
    const file = new File([pdfBlob], pdfFileName(), { type: "application/pdf" });
    try {
      await navigator.share({ files: [file] });
    } catch (err) {
      if ((err as Error)?.name !== "AbortError") {
        handleDownloadPdf();
        return;
      }
    }
    setPdfMenuOpen(false);
  }

  return (
    <div>
      {previewing ? (
        <div className="no-print mb-4 flex flex-wrap items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => setPreviewing(false)}
            className="rounded-lg border border-border-strong bg-surface px-3 py-1.5 text-sm font-semibold hover:border-accent"
          >
            ← Back to editing
          </button>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handlePrint}
              className="rounded-lg border border-accent bg-accent px-3 py-1.5 text-sm font-semibold text-white hover:bg-accent-strong"
            >
              🖨 Print
            </button>
            <div ref={pdfMenuRef} className="relative">
              <button
                type="button"
                onClick={handleCreatePdf}
                disabled={pdfGenerating}
                className="rounded-lg border border-accent bg-surface px-3 py-1.5 text-sm font-semibold text-accent-strong hover:bg-accent-soft disabled:opacity-60"
              >
                {pdfGenerating ? "Generating…" : "📄 Create PDF"}
              </button>
              {pdfMenuOpen && (
                <div className="absolute right-0 top-full z-20 mt-1 w-56 rounded-lg border border-border-strong bg-surface p-1.5 shadow-lg">
                  <button
                    type="button"
                    onClick={handleDownloadPdf}
                    className="block w-full rounded-md px-2.5 py-2 text-left text-sm font-semibold text-foreground hover:bg-accent-soft"
                  >
                    ⬇ Download PDF
                  </button>
                  {canShareFiles && (
                    <button
                      type="button"
                      onClick={handleSharePdf}
                      className="block w-full rounded-md px-2.5 py-2 text-left text-sm font-semibold text-foreground hover:bg-accent-soft"
                    >
                      💬 Share via Messages/Mail
                    </button>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      ) : (
        <div className="print:hidden">
          <div className="no-print mb-2 flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => startTransition(() => copyFromLastWeekAction(date))}
              disabled={pending}
              className="rounded-lg border border-border-strong bg-surface px-3 py-1.5 text-sm font-semibold hover:border-accent"
            >
              ↺ Start from last week
            </button>
            <button
              type="button"
              onClick={() => startTransition(() => pullSongsFromLogAction(date))}
              disabled={pending || !hasMatchingService}
              title={hasMatchingService ? undefined : "Nothing logged for this date in the Service Log yet"}
              className="rounded-lg border border-border-strong bg-surface px-3 py-1.5 text-sm font-semibold hover:border-accent disabled:opacity-50"
            >
              🔄 Pull from Service Log
            </button>
            <span className="flex-1" />
            <button
              type="button"
              disabled={visPending}
              onClick={() => startVisTransition(() => setOosVisibleToTeamAction(date, !visibleToTeam))}
              title={
                visibleToTeam
                  ? "The team can see this date's Order of Service — click to hide it again"
                  : "Not shared with the team yet — click to make this date's Order of Service visible to them"
              }
              className={
                "flex items-center gap-2 rounded-lg border px-3 py-1.5 text-sm font-semibold disabled:opacity-60 " +
                (visibleToTeam ? "border-good bg-good-soft text-good" : "border-border-strong bg-surface text-text-muted")
              }
            >
              {/* Label before the switch, not after — Comic Neue's capital
                  "V" has an unusual swash at the top that, sitting flush
                  against the switch's round knob, reads as if the knob
                  were cutting the letter off. */}
              <span>{visibleToTeam ? "Visible to team" : "Not visible to team"}</span>
              <span
                className={
                  "relative h-[18px] w-8 flex-none rounded-full border transition-colors " +
                  (visibleToTeam ? "border-good bg-good" : "border-border-strong bg-surface-sunk")
                }
              >
                <span
                  className={
                    // left-0 is load-bearing, not redundant with the translate below: left
                    // and right are both auto by default, and this button inherits
                    // text-align: center, so the browser resolves that auto position as
                    // if centering the knob rather than flush against the left edge —
                    // pinning left explicitly is what makes the translate distances below
                    // actually correct instead of overshooting to the right.
                    "absolute top-[1px] left-0 h-[14px] w-[14px] rounded-full bg-surface shadow transition-transform " +
                    (visibleToTeam ? "translate-x-[15px]" : "translate-x-[1px]")
                  }
                />
              </span>
            </button>
            <button
              type="button"
              onClick={() => setPreviewing(true)}
              className="rounded-lg border border-border-strong bg-surface px-3 py-1.5 text-sm font-semibold hover:border-accent"
            >
              👁 Preview
            </button>
            <button
              type="button"
              onClick={handleShare}
              className="rounded-lg border border-accent bg-surface px-3 py-1.5 text-sm font-semibold text-accent-strong hover:bg-accent-soft"
            >
              💬 Text list
            </button>
            {justCopied && (
              <span className="no-print text-xs font-semibold text-text-faint">Copied!</span>
            )}
          </div>
          <p className="no-print mb-4 text-xs text-text-faint">
            &quot;Start from last week&quot; keeps the run sheet, clears just the songs. &quot;Pull
            from Service Log&quot; adds each logged song under the item you picked for it on the
            Service Log (Worship, if you didn&apos;t pick one), plus the pastor&apos;s message and
            scripture under Message, from what&apos;s already logged for this date.
          </p>

          <div className="no-print mb-5 flex justify-center">
            <button
              type="button"
              onClick={() => addItem(null)}
              title="Add item at top"
              className="flex h-7 w-7 items-center justify-center rounded-full border border-border-strong bg-surface text-text-muted hover:border-accent hover:text-accent-strong"
            >
              +
            </button>
          </div>

          {items.length === 0 && (
            <p className="rounded-lg border border-dashed border-border-strong p-6 text-center text-sm text-text-faint italic">
              Nothing here yet — try &quot;Start from last week&quot; to bring in your usual run
              sheet.
            </p>
          )}

          <div>
            {items.flatMap((item, i) => [
              // Each item is its own bubble sitting on a little peeking
              // stack, instead of one continuous bordered list — the
              // alternating color the old striped rows carried lives in the
              // peek now, and the numbered stamp gives each item an
              // unambiguous position even before you read it.
              <div key={item.id} className="relative my-4">
                <div
                  className={
                    "pointer-events-none absolute inset-0 translate-x-1.5 translate-y-1.5 rounded-2xl border " +
                    (i % 2 === 1 ? "border-warn-soft-border bg-warn-soft" : "border-accent-soft-border bg-accent-soft")
                  }
                />
                <div
                  className={
                    "pointer-events-none absolute inset-0 translate-x-3 translate-y-2.5 rounded-2xl opacity-90 " +
                    (i % 2 === 1 ? "bg-warn-soft-border" : "bg-accent-soft-border")
                  }
                />
                <span
                  className={
                    "font-mono-tab no-print absolute -top-3.5 left-5 z-10 flex h-7 w-7 items-center justify-center rounded-full text-[0.8rem] font-bold text-white shadow " +
                    (i % 2 === 1 ? "bg-warn" : "bg-accent-strong")
                  }
                >
                  {i + 1}
                </span>
                <OosRow
                  item={item}
                  assigneeNames={assigneeNames}
                  library={library}
                  otherItems={items.filter((other) => other.id !== item.id)}
                  canMoveUp={i > 0}
                  canMoveDown={i < items.length - 1}
                />
              </div>,
              <div key={`${item.id}-insert`} className="no-print flex justify-center">
                <button
                  type="button"
                  onClick={() => addItem(item.id)}
                  title="Insert a new item here"
                  className="flex h-7 w-7 items-center justify-center rounded-full border border-border-strong bg-surface text-text-faint shadow-sm hover:border-accent hover:text-accent-strong"
                >
                  +
                </button>
              </div>,
            ])}
          </div>
        </div>
      )}

      {/* The run sheet as it actually prints: plain text, no boxes — matches the
          owner's Mac Notes format. Shown on screen only while previewing;
          `print:block` makes it (and only it) visible when actually printing,
          regardless of whether Preview was opened first. */}
      <div className={(previewing ? "block " : "hidden ") + "print:block"}>
        <PrintView date={date} items={items} previewing={previewing} />
      </div>
    </div>
  );
}

// A note on one song, not the item it's under -- its own small debounced
// save rather than OosRow's full echo-tracking machinery, since nothing
// else ever rewrites a song's note out from under this input the way
// "Pull from Service Log" can rewrite an item's detail.
function SongNote({ linkId, initialValue }: { linkId: string; initialValue: string }) {
  const [value, setValue] = useState(initialValue);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);

  function edit(v: string) {
    setValue(v);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => void updateSongNoteAction(linkId, v), 600);
  }

  function flush() {
    clearTimeout(timer.current);
    void updateSongNoteAction(linkId, value);
  }

  return (
    <input
      value={value}
      onChange={(e) => edit(e.target.value)}
      onBlur={flush}
      placeholder="Note for this song…"
      className="w-full min-w-[160px] flex-1 rounded-md border border-border-strong bg-surface px-2 py-1 text-xs text-text-muted md:w-56 md:flex-none"
    />
  );
}

function OosRow({
  item,
  assigneeNames,
  library,
  otherItems,
  canMoveUp,
  canMoveDown,
}: {
  item: OosItemWithSongs;
  assigneeNames: string[];
  library: SongLibraryRow[];
  otherItems: OosItemWithSongs[];
  canMoveUp: boolean;
  canMoveDown: boolean;
}) {
  const [label, setLabel] = useState(item.label);
  const [assignee, setAssignee] = useState(item.assignee ?? "");
  const [detail, setDetail] = useState(item.detail ?? "");
  const [notes, setNotes] = useState(item.notes ?? "");
  const [, startTransition] = useTransition();
  const [inFlight, setInFlight] = useState(0);
  const [justSaved, setJustSaved] = useState(false);
  const [saveFailed, setSaveFailed] = useState(false);
  const pending = inFlight > 0;

  // Edits autosave shortly after you stop typing (and instantly on blur), so
  // nothing depends on leaving the field first. Refs hold the latest text and
  // what the server last got, so flushing never reads stale state.
  const itemId = item.id;
  const initial = {
    label: item.label,
    assignee: item.assignee ?? "",
    detail: item.detail ?? "",
    notes: item.notes ?? "",
  };
  const latest = useRef({ ...initial });
  const saved = useRef({ ...initial });
  const timers = useRef<Partial<Record<Field, ReturnType<typeof setTimeout>>>>({});
  const chain = useRef<Promise<void>>(Promise.resolve());
  const assigneeNamesRef = useRef(assigneeNames);
  useEffect(() => {
    assigneeNamesRef.current = assigneeNames;
  }, [assigneeNames]);

  // Tracks, per field, whether we're still waiting to see our own last
  // write echoed back through props. Set when a save is dispatched, cleared
  // only once an incoming prop value actually matches what we sent — not
  // merely once the save's own request/response cycle finishes (see below).
  const awaitingEcho = useRef<Record<Field, boolean>>({ label: false, assignee: false, detail: false, notes: false });

  const save = useCallback(
    (field: Field): Promise<void> => {
      clearTimeout(timers.current[field]);
      delete timers.current[field];
      // updateItemFieldAction trims before persisting, so a debounced save
      // that catches an ordinary trailing space mid-sentence (typing
      // "Pastor " just before the next word) would otherwise send and
      // record an untrimmed value here while the server stores the trimmed
      // one — the next revalidation's echo then wouldn't match what we
      // think we saved, reads as an external edit, and overwrites the field
      // with the server's trimmed snapshot, dropping anything typed since.
      // Trimming here keeps our own bookkeeping identical to what the
      // server actually persists; the visible input text is untouched since
      // display is driven by `edit()`, not by this value.
      const value = latest.current[field].trim();
      if (value === saved.current[field]) return chain.current;
      saved.current[field] = value;
      awaitingEcho.current[field] = true;
      // Saves run one after another so an older value can't land last.
      const run = chain.current
        .then(async () => {
          await updateItemFieldAction(itemId, field, value);
          setSaveFailed(false);
        })
        .catch(() => {
          // Only back off if nothing newer has been queued for this field
          // since this attempt — if the user kept typing and a later save
          // already took over, it owns `saved`/`awaitingEcho` now and this
          // older failure must not stomp on that bookkeeping.
          if (saved.current[field] !== value) return;
          // Let the next edit (or blur) retry instead of believing it saved.
          saved.current[field] = "\u0000unsaved";
          // Don't leave external changes (e.g. a Pull) permanently blocked
          // for this field just because this one save attempt failed —
          // there's no echo coming for a save that never landed.
          awaitingEcho.current[field] = false;
          setSaveFailed(true);
        })
        .finally(() => {
          setInFlight((n) => n - 1);
          setJustSaved(true);
          setTimeout(() => setJustSaved(false), 1500);
        });
      setInFlight((n) => n + 1);
      chain.current = run;
      return run;
    },
    [itemId],
  );

  // Only when they're done with the field: learning the name on every
  // debounced save would add "T", "To", "Tom" to the quick picks as they type.
  const commitAssignee = useCallback(async () => {
    await save("assignee");
    const name = latest.current.assignee.trim();
    if (name && !assigneeNamesRef.current.includes(name)) {
      assigneeNamesRef.current = [...assigneeNamesRef.current, name];
      await addAssigneeNameAction(name).catch(() => {});
    }
  }, [save]);

  const flush = useCallback(async () => {
    await Promise.all([save("label"), save("detail"), save("notes"), commitAssignee()]);
  }, [save, commitAssignee]);

  useEffect(() => {
    const unregister = registerFlusher(flush);
    const onHide = () => void flush();
    window.addEventListener("pagehide", onHide);
    document.addEventListener("visibilitychange", onHide);
    return () => {
      unregister();
      window.removeEventListener("pagehide", onHide);
      document.removeEventListener("visibilitychange", onHide);
      void flush();
    };
  }, [flush]);

  // This row keeps its own id across re-renders (React reuses the same
  // instance, useState's initial value only applies once), so a field
  // changed by something OTHER than this row's own inputs — "Pull from
  // Service Log" overwriting Message's detail is the one case today — would
  // otherwise never show up here: the input would keep displaying whatever
  // was there before, even though the database already has the new value.
  // Comparing against `saved` (what WE last wrote) tells an external change
  // apart from the echo of our own save landing back through props.
  //
  // One wrinkle: a save's own request/response finishing does not mean its
  // revalidated props have reached this component yet — those can arrive
  // slightly later, as a separate update. In that gap, a stale prop update
  // (still reflecting the pre-edit value, e.g. from the page's own refresh
  // cycle) can slip through, read as "external" since it doesn't match
  // `saved`, and clobber whatever's since been typed. `awaitingEcho` closes
  // that gap: once a save is dispatched, nothing is treated as external for
  // that field until a prop value actually matches what we sent.
  useEffect(() => {
    const incoming: Record<Field, string> = {
      label: item.label,
      assignee: item.assignee ?? "",
      detail: item.detail ?? "",
      notes: item.notes ?? "",
    };
    (Object.keys(incoming) as Field[]).forEach((field) => {
      const value = incoming[field];
      if (value === saved.current[field]) {
        awaitingEcho.current[field] = false;
        return;
      }
      if (awaitingEcho.current[field] || value === latest.current[field]) return;
      latest.current[field] = value;
      saved.current[field] = value;
      if (field === "label") setLabel(value);
      else if (field === "assignee") setAssignee(value);
      else if (field === "detail") setDetail(value);
      else setNotes(value);
    });
  }, [item.label, item.assignee, item.detail, item.notes]);

  function edit(field: Field, value: string) {
    latest.current[field] = value;
    if (field === "label") setLabel(value);
    else if (field === "assignee") setAssignee(value);
    else if (field === "detail") setDetail(value);
    else setNotes(value);
    clearTimeout(timers.current[field]);
    timers.current[field] = setTimeout(() => void save(field), 600);
  }

  return (
    <div className="relative z-[1] flex flex-col gap-2 rounded-2xl border border-border-strong bg-surface p-4 shadow-[0_5px_16px_rgba(30,25,15,0.12)] md:flex-row md:gap-3">
      <div className="no-print flex flex-none gap-1 md:flex-col md:pt-0.5">
        <button
          type="button"
          onClick={() => startTransition(() => moveItemAction(item.id, "up"))}
          disabled={!canMoveUp}
          title="Move up"
          className="flex h-9 w-9 items-center justify-center rounded-md border border-border-strong text-text-faint hover:border-accent hover:text-accent-strong disabled:opacity-30 disabled:hover:border-border-strong disabled:hover:text-text-faint"
        >
          ↑
        </button>
        <button
          type="button"
          onClick={() => startTransition(() => moveItemAction(item.id, "down"))}
          disabled={!canMoveDown}
          title="Move down"
          className="flex h-9 w-9 items-center justify-center rounded-md border border-border-strong text-text-faint hover:border-accent hover:text-accent-strong disabled:opacity-30 disabled:hover:border-border-strong disabled:hover:text-text-faint"
        >
          ↓
        </button>
        <button
          type="button"
          onClick={() => startTransition(() => removeItemAction(item.id))}
          title="Remove this item"
          className="flex h-9 w-9 items-center justify-center rounded-md text-text-faint hover:bg-accent-soft hover:text-accent"
        >
          ✕
        </button>
      </div>

      <div className="flex min-w-0 flex-1 flex-col gap-1.5">
        <div className="flex flex-wrap items-center gap-2">
          <input
            value={label}
            onChange={(e) => edit("label", e.target.value)}
            onBlur={() => void save("label")}
            className="min-w-[150px] flex-1 rounded-md border border-transparent px-1 py-0.5 font-bold hover:border-border-strong hover:bg-surface focus:border-border-strong focus:bg-surface focus:outline-none"
          />
          {(pending || justSaved || saveFailed) && (
            <span
              className={
                "no-print text-xs font-semibold " + (saveFailed && !pending ? "text-warn" : "text-text-faint")
              }
            >
              {pending ? "Saving…" : saveFailed ? "⚠ Not saved — edit again to retry" : "✓ Saved"}
            </span>
          )}
          <div className="flex flex-col items-start gap-1">
            <input
              value={assignee}
              onChange={(e) => edit("assignee", e.target.value)}
              onBlur={() => void commitAssignee()}
              placeholder="Assigned to…"
              className="w-40 rounded-full border border-border-strong bg-surface-sunk px-3 py-1 text-sm text-text-muted"
            />
            <div className="no-print flex flex-wrap gap-1">
              {assigneeNames.map((name) => (
                <span key={name} className="inline-flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => {
                      edit("assignee", name);
                      void save("assignee");
                    }}
                    className="rounded-full border border-dashed border-border-strong px-1.5 py-0.5 text-[0.65rem] text-text-faint hover:border-accent hover:text-accent-strong"
                  >
                    {name}
                  </button>
                  <button
                    type="button"
                    aria-label={`Remove ${name} from quick picks`}
                    onClick={() => startTransition(() => removeAssigneeNameAction(name))}
                    className="text-[0.6rem] text-text-faint hover:text-accent"
                  >
                    ✕
                  </button>
                </span>
              ))}
            </div>
          </div>
        </div>

        <input
          value={detail}
          onChange={(e) => edit("detail", e.target.value)}
          onBlur={() => void save("detail")}
          placeholder="Scripture reference, a note for the team…"
          className="font-mono-tab w-full rounded-md border border-border-strong bg-surface px-2.5 py-1.5 text-sm"
        />

        <div className="flex flex-col gap-1.5">
          {item.songs.map((s) => (
            <div key={s.linkId} className="flex flex-wrap items-center gap-1.5">
              <span className="flex items-center gap-1.5 rounded-lg border border-border bg-surface-sunk py-1.5 pr-1 pl-1.5 text-sm">
                <HymnBadge hymnNumber={s.hymnNumber} />
                <span className="font-medium">{s.title}</span>
                {otherItems.length > 0 && (
                  <select
                    value=""
                    onChange={(e) => {
                      const targetId = e.target.value;
                      if (targetId) startTransition(() => moveSongToItemAction(s.linkId, targetId));
                    }}
                    aria-label={`Move ${s.title} to a different item`}
                    title="Move to a different item"
                    className="no-print rounded border border-transparent bg-transparent py-0.5 pr-5 pl-1 text-xs text-text-faint hover:border-border-strong hover:bg-surface hover:text-accent-strong"
                  >
                    <option value="">Move to…</option>
                    {otherItems.map((other) => (
                      <option key={other.id} value={other.id}>
                        {other.label || "(untitled)"}
                      </option>
                    ))}
                  </select>
                )}
                <button
                  type="button"
                  aria-label="Remove song"
                  onClick={() => startTransition(() => removeSongFromItemAction(s.linkId))}
                  className="no-print flex h-7 w-7 items-center justify-center rounded text-text-faint hover:bg-accent-soft hover:text-accent"
                >
                  ✕
                </button>
              </span>
              <SongNote linkId={s.linkId} initialValue={s.notes ?? ""} />
            </div>
          ))}
          <span className="no-print">
            <SongPickerButton itemId={item.id} library={library} />
          </span>
        </div>
      </div>

      <div className="flex w-full flex-none flex-col gap-1 md:w-48">
        <label className="text-[0.65rem] font-semibold tracking-wide text-text-faint uppercase">Notes</label>
        <textarea
          value={notes}
          onChange={(e) => edit("notes", e.target.value)}
          onBlur={() => void save("notes")}
          placeholder="Internal note — prints on the right…"
          rows={2}
          className="w-full resize-none rounded-md border border-border-strong bg-surface px-2.5 py-1.5 text-sm"
        />
      </div>
    </div>
  );
}

function songTag(hymnNumber: string): string {
  if (!hymnNumber) return "";
  return hymnNumber === "Comp" ? "(comp)" : `(#${hymnNumber})`;
}

// Just the songs, not the whole run sheet — this is what actually gets
// texted to the praise team, so prayers/announcements/assignees stay out of
// it. Same "Opening Song inlines its one song" convention as PrintItem, for
// the same reason: that's the shape the owner already texts by hand.
function buildSongsShareText(date: string, items: OosItemWithSongs[]): string {
  const songItems = items.filter((item) => item.songs.length > 0);
  if (songItems.length === 0) {
    return `🎵 ${isoToMdy(date)} — no songs picked yet.`;
  }

  const lines = [`🎵 ${isoToMdy(date)} — this Sunday's songs:`];
  for (const item of songItems) {
    const label = item.label.replace(/:+\s*$/, "");
    const inlineSong = label === "Opening Song" && item.songs.length === 1 ? item.songs[0] : null;
    if (inlineSong) {
      lines.push(`${label}: ${inlineSong.title} ${songTag(inlineSong.hymnNumber)}`.trim());
    } else {
      lines.push(`${label}:`);
      item.songs.forEach((s, i) => lines.push(`${i + 1}. ${s.title} ${songTag(s.hymnNumber)}`.trim()));
    }
  }
  return lines.join("\n");
}

// Fetches a same-origin static asset and hands it back as a data URI --
// jsPDF's addImage needs the image bytes already in hand, not a URL to go
// fetch itself.
async function loadImageDataUri(src: string): Promise<string> {
  const res = await fetch(src);
  const blob = await res.blob();
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}

function hexToRgb(hex: string): [number, number, number] {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

// jsPDF has no native gradient fill, so this fakes one the way a raster
// gradient has always been faked: enough thin vertical slices, each one
// flat-filled with the color interpolated at that point, that the seams
// disappear at normal viewing/print resolution. Same four stops as the
// browser print view's CSS gradient (globals.css's .oos-print-bar), so the
// PDF and the printed page read as the same design, not two approximations
// of it.
function drawGradientBar(doc: InstanceType<typeof jsPDF>, x: number, y: number, w: number, h: number) {
  const stops: [number, string][] = [
    [0, "#0a3b64"],
    [0.45, "#1f5c8a"],
    [0.75, "#5286ad"],
    [1, "#96b4cc"],
  ];
  const steps = 80;
  const sliceWidth = w / steps;
  for (let i = 0; i < steps; i++) {
    const t = i / (steps - 1);
    let [t0, c0] = stops[0];
    let [t1, c1] = stops[stops.length - 1];
    for (let k = 0; k < stops.length - 1; k++) {
      if (t >= stops[k][0] && t <= stops[k + 1][0]) {
        [t0, c0] = stops[k];
        [t1, c1] = stops[k + 1];
        break;
      }
    }
    const localT = t1 === t0 ? 0 : (t - t0) / (t1 - t0);
    const rgb0 = hexToRgb(c0);
    const rgb1 = hexToRgb(c1);
    const r = rgb0[0] + (rgb1[0] - rgb0[0]) * localT;
    const g = rgb0[1] + (rgb1[1] - rgb0[1]) * localT;
    const b = rgb0[2] + (rgb1[2] - rgb0[2]) * localT;
    doc.setFillColor(r, g, b);
    // The +0.75 overlap keeps adjacent slices from leaving hairline white
    // gaps between them at render resolution.
    doc.rect(x + i * sliceWidth, y, sliceWidth + 0.75, h, "F");
  }
}

// Drawn at the top of any page past the first, once an item doesn't fit on
// the page it was about to go on — no logo, no gradient bar, matching the
// browser print view's own .oos-print-continuation, so a run sheet long
// enough to spill over still reads as "still this sheet" rather than a
// loose page of numbers with no header. Returns the y position content
// should resume at.
function drawContinuationHeader(doc: InstanceType<typeof jsPDF>, margin: number, maxWidth: number, dateText: string): number {
  let y = margin;
  doc.setFont("helvetica", "bold");
  doc.setFontSize(10);
  doc.setTextColor(115, 108, 94);
  doc.text(`Order of Service  ·  ${dateText}  ·  continued`, margin, y);
  doc.setTextColor(0, 0, 0);
  y += 10;
  doc.setDrawColor(225, 222, 215);
  doc.line(margin, y, margin + maxWidth, y);
  y += 16;
  return y;
}

type PdfLine = { text: string; bold: boolean; indent: number };

// Same branching as PrintItem (see below): a trailing colon the owner
// already typed is stripped, "Opening Song" inlines its one song, and
// detail always gets its own bulleted line regardless of which headline
// branch fired. Lines come back pre-wrapped to the page width so the
// caller can measure the headline/detail block's height before committing
// it to a page or drawing its background. Songs are handled separately
// (buildSongEntry) since each can carry its own note, independent of the
// headline's. Who's assigned is drawn in its own column by the caller, not
// part of this text at all.
function buildItemLines(
  doc: InstanceType<typeof jsPDF>,
  item: OosItemWithSongs,
  maxWidth: number,
): { lines: PdfLine[]; listSongs: OosItemWithSongs["songs"] } {
  const label = item.label.replace(/:+\s*$/, "");
  // A song with its own note can't be folded into the headline -- there'd
  // be nowhere left to show that note next to it. Whether the item has an
  // assignee no longer matters here, since the assignee has its own column.
  const inlineSong =
    label === "Opening Song" && item.songs.length === 1 && !item.songs[0].notes ? item.songs[0] : null;
  const listSongs = inlineSong ? [] : item.songs;

  let headLine = label;
  if (inlineSong) {
    headLine += `: ${inlineSong.title} ${songTag(inlineSong.hymnNumber)}`.trimEnd();
  } else if (item.detail || listSongs.length > 0) {
    headLine += ":";
  }

  const lines: PdfLine[] = [];
  doc.setFont("helvetica", "bold");
  doc.setFontSize(13);
  for (const l of doc.splitTextToSize(headLine, maxWidth) as string[]) {
    lines.push({ text: l, bold: true, indent: 0 });
  }

  doc.setFont("helvetica", "normal");
  doc.setFontSize(13);
  if (item.detail) {
    for (const l of doc.splitTextToSize(`• ${item.detail}`, maxWidth - 16) as string[]) {
      lines.push({ text: l, bold: false, indent: 16 });
    }
  }

  return { lines, listSongs };
}

type PdfSongEntry = {
  numberText: string;
  numberWidth: number;
  titleLines: string[];
  noteLines: string[];
  blockHeight: number;
};

// A song's own line plus, when it has one, its own note -- measured the
// same way the headline/detail block is (wrapped text, a note column that
// only reserves space when present, block height the taller of the two)
// but independent of the item's own note, since a song can have one when
// the item doesn't and vice versa. The number is measured and returned
// separately from the title, not baked into one wrapped string -- the
// caller draws the number once and every title line (first included) at
// the same indent past it, a hanging indent, so a wrapped title tucks in
// under itself instead of falling back to the number's own column, where
// it would be easy to mistake for its own line.
function buildSongEntry(
  doc: InstanceType<typeof jsPDF>,
  song: OosItemWithSongs["songs"][number],
  index: number,
  textWidth: number,
  notesColWidth: number,
  lineHeight: number,
  notesFontSize: number,
  notesLineHeight: number,
): PdfSongEntry {
  doc.setFont("helvetica", "normal");
  doc.setFontSize(13);
  const numberText = `${index + 1}.`;
  const numberWidth = doc.getTextWidth(numberText);
  const titleGap = 4;
  const titleText = `${song.title} ${songTag(song.hymnNumber)}`.trimEnd();
  const titleLines = doc.splitTextToSize(titleText, textWidth - numberWidth - titleGap) as string[];

  doc.setFont("helvetica", "normal");
  doc.setFontSize(notesFontSize);
  const noteLines = song.notes ? (doc.splitTextToSize(song.notes, notesColWidth) as string[]) : [];

  const textHeight = titleLines.length * lineHeight;
  const noteHeight = noteLines.length * notesLineHeight;
  return { numberText, numberWidth, titleLines, noteLines, blockHeight: Math.max(textHeight, noteHeight) + 10 };
}

// Same content and line-by-line shape as PrintItem/PrintView (the full run
// sheet, not just songs — this is "the Order of Service", not the text-share
// summary) — logo, title, date, the navy gradient bar, and the same
// alternating row background, just drawn directly with jsPDF instead of
// relying on the browser's print engine. That trades away the page's
// actual Comic Neue font (jsPDF ships standard PDF fonts only; embedding a
// custom TTF is more than this needs) for a PDF that's generated client-side
// with no server round-trip — the logo load is the only async step.
export async function buildOrderOfServicePdf(date: string, items: OosItemWithSongs[]): Promise<Blob> {
  const doc = new jsPDF({ unit: "pt", format: "letter" });
  const margin = 36;
  const pageHeight = doc.internal.pageSize.getHeight();
  const pageWidth = doc.internal.pageSize.getWidth();
  const maxWidth = pageWidth - margin * 2;
  const lineHeight = 13 * 1.35;
  let y = margin;

  const logoDataUri = await loadImageDataUri("/logo.png");
  const logoSize = 34;
  doc.addImage(logoDataUri, "PNG", margin, y, logoSize, logoSize);

  doc.setFont("helvetica", "bold");
  doc.setFontSize(20);
  doc.setTextColor(0, 0, 0);
  doc.text("Order of Service", margin + logoSize + 12, y + logoSize / 2 + 7);

  doc.setFont("helvetica", "bold");
  doc.setFontSize(11);
  doc.setTextColor(115, 108, 94);
  const dateText = isoToMdy(date);
  doc.text(dateText, margin + maxWidth - doc.getTextWidth(dateText), y + logoSize / 2 + 4);
  doc.setTextColor(0, 0, 0);

  y += logoSize + 14;
  drawGradientBar(doc, margin, y, maxWidth, 7);
  y += 7 + 16;

  if (items.length === 0) {
    doc.setFont("helvetica", "normal");
    doc.setFontSize(13);
    doc.text("Nothing here yet.", margin, y);
  } else {
    // Each item's own row number, not the song lists under it (those keep
    // their own "1. Song Title" numbering, untouched and unrelated). Black
    // and regular weight, with a wide gap before the text, matching the
    // print view -- not bold, same reasoning as there: no font-quirk risk
    // in jsPDF's own "helvetica", but keeping both renders visually
    // identical is the whole point.
    const numberColWidth = 28;
    // Who's assigned and the notes margin are both fixed columns, reserved
    // on every row whether or not that particular row has anything in
    // them -- not conditionally reclaimed by the headline the way they
    // used to be. A column whose position depends on that row's own
    // content drifts left or right row to row; a genuinely fixed one is
    // what keeps "who" lined up all the way down the sheet, matching the
    // print view's CSS grid for the same reason. Tighter than their first
    // pass -- neither needs as much room as it was getting, and every
    // point reclaimed goes straight to the headline column, which is what
    // was actually driving most of the line-wrapping.
    const whoColWidth = 60;
    const whoGap = 10;
    const whoFontSize = 10;
    const whoLineHeight = whoFontSize * 1.35;
    const notesColWidth = 95;
    const notesGap = 11;
    const notesFontSize = 10;
    const notesLineHeight = notesFontSize * 1.35;
    const songIndent = 16;
    const whoX = margin + maxWidth - notesColWidth - notesGap - whoColWidth;
    const notesX = margin + maxWidth - notesColWidth;
    const headlineContentWidth = whoX - whoGap - (margin + numberColWidth);
    const songTextWidth = headlineContentWidth - songIndent;

    items.forEach((item, i) => {
      const { lines, listSongs } = buildItemLines(doc, item, headlineContentWidth);
      const headlineTextHeight = lines.length * lineHeight;

      doc.setFont("helvetica", "normal");
      doc.setFontSize(notesFontSize);
      const itemNoteLines = item.notes ? (doc.splitTextToSize(item.notes, notesColWidth) as string[]) : [];
      const itemNoteHeight = itemNoteLines.length * notesLineHeight;

      doc.setFont("helvetica", "normal");
      doc.setFontSize(whoFontSize);
      const whoLines = item.assignee ? (doc.splitTextToSize(item.assignee, whoColWidth) as string[]) : [];
      const whoHeight = whoLines.length * whoLineHeight;

      const headlineBlockHeight = Math.max(headlineTextHeight, itemNoteHeight, whoHeight) + 10;

      const songEntries = listSongs.map((s, si) =>
        buildSongEntry(doc, s, si, songTextWidth, notesColWidth, lineHeight, notesFontSize, notesLineHeight),
      );

      const totalBlockHeight = headlineBlockHeight + songEntries.reduce((sum, e) => sum + e.blockHeight, 0);

      if (y + totalBlockHeight > pageHeight - margin) {
        doc.addPage();
        y = drawContinuationHeader(doc, margin, maxWidth, dateText);
      }

      // Same stripe color as the browser print view's .oos-print-stripe --
      // fixed, not a theme token, since paper is always white regardless of
      // the owner's screen being in dark mode. A plain neutral gray, not
      // the app's warm off-white, for the same reason as there: a near-
      // white warm tint is where home printers are most likely to show an
      // unintended yellow cast.
      if (i % 2 === 1) {
        doc.setFillColor(233, 233, 233);
        doc.rect(margin - 6, y - 3, maxWidth + 12, totalBlockHeight, "F");
      }

      doc.setFont("helvetica", "normal");
      doc.setFontSize(13);
      doc.setTextColor(0, 0, 0);
      doc.text(`${i + 1}.`, margin + numberColWidth - 8, y + 12, { align: "right" });

      let ly = y + 12;
      for (const line of lines) {
        doc.setFont("helvetica", line.bold ? "bold" : "normal");
        doc.setFontSize(13);
        doc.text(line.text, margin + numberColWidth + line.indent, ly);
        ly += lineHeight;
      }

      // Black, same reasoning as the print view's assignee column: fixed
      // regardless of dark/light, not bold since nothing else on this row
      // is either. Smaller than the headline so it reads as its own
      // column rather than a second headline.
      if (whoLines.length) {
        doc.setFont("helvetica", "normal");
        doc.setFontSize(whoFontSize);
        doc.setTextColor(0, 0, 0);
        let wy = y + 12;
        for (const wl of whoLines) {
          doc.text(wl, whoX, wy);
          wy += whoLineHeight;
        }
        doc.setTextColor(0, 0, 0);
      }

      if (item.notes) {
        doc.setDrawColor(225, 222, 215);
        doc.line(notesX - notesGap / 2, y - 3, notesX - notesGap / 2, y - 3 + headlineBlockHeight);
        doc.setFont("helvetica", "normal");
        doc.setFontSize(notesFontSize);
        // Black, not the muted gray (115, 108, 94) this used to be — that
        // warm mid-gray prints noticeably lighter on paper than it renders
        // on screen, which is what actually made these notes hard to
        // read; the smaller font size already carries the visual
        // hierarchy without needing a lighter color too.
        doc.setTextColor(0, 0, 0);
        let noteY = y + 9;
        for (const nl of itemNoteLines) {
          doc.text(nl, notesX, noteY);
          noteY += notesLineHeight;
        }
        doc.setTextColor(0, 0, 0);
      }

      // Each song drawn below the headline block, in its own vertical slot
      // (songEntries[si].blockHeight) -- so a song's note sits next to just
      // that song's line, not the item's headline above it. Songs have no
      // assignee of their own, so nothing is drawn in the "who" column for
      // these rows -- it just stays the reserved blank space it already is.
      let songY = y + headlineBlockHeight;
      listSongs.forEach((s, si) => {
        const entry = songEntries[si];
        doc.setFont("helvetica", "normal");
        doc.setFontSize(13);
        doc.setTextColor(0, 0, 0);
        const numberX = margin + numberColWidth + songIndent;
        const titleX = numberX + entry.numberWidth + 4;
        doc.text(entry.numberText, numberX, songY + 12);
        let sly = songY + 12;
        for (const l of entry.titleLines) {
          doc.text(l, titleX, sly);
          sly += lineHeight;
        }
        if (s.notes) {
          doc.setDrawColor(225, 222, 215);
          doc.line(notesX - notesGap / 2, songY, notesX - notesGap / 2, songY + entry.blockHeight);
          doc.setFont("helvetica", "normal");
          doc.setFontSize(notesFontSize);
          doc.setTextColor(0, 0, 0);
          let noteY = songY + 9;
          for (const nl of entry.noteLines) {
            doc.text(nl, notesX, noteY);
            noteY += notesLineHeight;
          }
          doc.setTextColor(0, 0, 0);
        }
        songY += entry.blockHeight;
      });

      y += totalBlockHeight + 4;
    });
  }

  return doc.output("blob");
}

// Plain-text run sheet: one label line per item, an optional note bullet, and
// songs either inline (a single song with no assignee, e.g. "Opening Song:
// Hosanna (comp)") or as a numbered list — matching how the owner formatted
// these by hand in Notes, not the app's card-editor look.
function PrintItem({ item, index, isEven }: { item: OosItemWithSongs; index: number; isEven: boolean }) {
  // Some labels already end with a colon the owner typed themselves
  // (habit from Notes) — strip it here so the line below never doubles up
  // into "Label::" when we add our own separator.
  const label = item.label.replace(/:+\s*$/, "");

  // Only "Opening Song" gets its single song inlined on the label line
  // (that's how the owner's own Notes formatted it — "Opening Song: Hosanna
  // (comp)"). Every other item, "Worship" especially, always lists its
  // songs as a numbered list, even with just one. A song with its own note
  // also can't be inlined -- there'd be nowhere left to show that note.
  // Who's assigned no longer lives on this line (see the grid below), so
  // an item having one doesn't rule out inlining its one song anymore.
  const inlineSong =
    label === "Opening Song" && item.songs.length === 1 && !item.songs[0].notes ? item.songs[0] : null;
  const listSongs = inlineSong ? [] : item.songs;

  let headLine = label;
  if (inlineSong) {
    headLine += `: ${inlineSong.title} ${songTag(inlineSong.hymnNumber)}`;
  } else if (item.detail || listSongs.length > 0) {
    headLine += ":";
  }

  // One combined grid for the headline row and every song row below it,
  // not a separate grid per row — so a long item-level note doesn't inflate
  // the headline row's own height and leave a dead gap of empty space
  // before the first song, just because the headline text itself is only
  // one line. Pinning the note out of grid flow (position: absolute, still
  // placed in column 4 via grid-column) is what actually does that: it
  // keeps the column alignment but stops its height from being able to
  // push anything else down at all, however many lines it runs to — a
  // fixed row-span guess undershoots as soon as the note needs more
  // lines than the headline/song rows naturally provide between them.
  // Only safe when no individual song also has its own note to show in
  // that same column; with one of those, the note stays a normal
  // single-row cell, same as before, so the two notes can't overlap.
  // And only when there's actually a song row below to protect from
  // being pushed down -- with none, this item's grid is just the one
  // headline row, so pinning leaves nothing to size that row to the
  // note's real height, and the note spills past the item's own box
  // into whatever renders next instead of stretching its row to fit.
  const anySongHasNotes = listSongs.some((s) => s.notes);
  const pinItemNotes = Boolean(item.notes) && !anySongHasNotes && listSongs.length > 0;

  return (
    <div
      className={"mb-1 rounded-md px-3 py-2 break-inside-avoid-page " + (isEven ? "oos-print-stripe" : "")}
    >
      <div className="oos-print-row" style={{ position: "relative" }}>
        {/* Black, not navy or text-accent: fixed either way so it reads the
            same regardless of the browser's dark/light setting, same
            reasoning as the stripe and header bar above it. Regular weight,
            not bold: the page's font stack leads with "Noteworthy", a macOS
            system font whose bold cut isn't a heavier version of the light
            cut but a visibly larger, chunkier design — bolding just this
            column made the numbers balloon next to the rest of the
            (unbolded) text. Color plus the wider gap before the text is
            enough to read as its own column without it. */}
        <p className="text-right text-lg" style={{ color: "#000000", gridColumn: 1, gridRow: 1 }}>
          {index}.
        </p>
        <div className="min-w-0" style={{ gridColumn: 2, gridRow: 1 }}>
          <p className="text-lg">{headLine}</p>
          {item.detail && <p className="pl-4 text-lg before:mr-1.5 before:content-['•']">{item.detail}</p>}
        </div>
        {/* Its own column, not folded into the headline text, so it lines
            up with every other row's and reads at a glance scanning down
            the sheet instead of requiring each line to be read in full.
            Black, same fixed-color reasoning as the number column, not
            bold for the same Noteworthy reason. Smaller than the headline
            so it reads as its own column rather than a second headline. */}
        <p className="min-w-0 text-[0.9375rem]" style={{ color: "#000000", gridColumn: 3, gridRow: 1 }}>
          {item.assignee}
        </p>
        {/* Always present so the grid's column widths stay fixed whether or
            not THIS row has a note -- an empty cell, not an omitted one,
            is what keeps "who" lined up row to row. The border only draws
            when there's actually a note in it. Fixed black, same reasoning
            as the assignee column: text-text-muted is a warm mid-gray that
            most home printers render noticeably lighter than it looks on
            screen, which is what actually made these notes hard to read
            on paper -- smaller size (text-base vs. text-lg) carries the
            visual hierarchy instead of a lighter color. Explicit grid-column
            on every cell here, not just this one, because an absolutely
            positioned grid item (see pinItemNotes) drops out of auto-
            placement entirely -- leaving the rest on auto would shift every
            cell after it one slot to the left. */}
        <p
          className={"text-base " + (item.notes ? "border-l border-border pl-3" : "")}
          style={{
            color: "#000000",
            gridColumn: 4,
            gridRow: 1,
            ...(pinItemNotes ? { position: "absolute", top: 0, left: 0 } : {}),
          }}
        >
          {item.notes}
        </p>
        {/* Each song its own row, same four columns as the headline so its
            text lines up under the headline's own "what" column and its
            note (if it has one) lines up in the same notes column -- the
            first and third cells are just left empty. Part of the same
            grid as the headline row above (not a separate one per song),
            so the item's own note can span across them. The number and
            title are separate flex children, not one run of text, so a
            title that wraps to a second line wraps inside its own box and
            tucks in under the title's own start instead of falling back to
            the number's column, where it would be easy to mistake for its
            own line. */}
        {listSongs.map((s, i) => (
          <Fragment key={s.linkId}>
            <p style={{ gridColumn: 1, gridRow: i + 2 }} />
            <p className="flex min-w-0 gap-1.5 pl-4 text-lg" style={{ gridColumn: 2, gridRow: i + 2 }}>
              <span className="flex-none">{i + 1}.</span>
              <span className="min-w-0">
                {s.title} {songTag(s.hymnNumber)}
              </span>
            </p>
            <p style={{ gridColumn: 3, gridRow: i + 2 }} />
            {anySongHasNotes && (
              <p
                className={"text-base " + (s.notes ? "border-l border-border pl-3" : "")}
                style={{ color: "#000000", gridColumn: 4, gridRow: i + 2 }}
              >
                {s.notes}
              </p>
            )}
          </Fragment>
        ))}
      </div>
    </div>
  );
}

// A US Letter page at the app's own 0.5in @page margin (globals.css) leaves
// a 10in printable height — 960px at the standard 96 CSS-px/inch browsers
// use for @page sizing. A small buffer under that keeps the estimate on
// the safe side of the real page boundary.
const PRINTABLE_HEIGHT_PX = 950;

export function PrintView({ date, items, previewing }: { date: string; items: OosItemWithSongs[]; previewing: boolean }) {
  const [breakBeforeIndex, setBreakBeforeIndex] = useState<number | null>(null);
  const headerRef = useRef<HTMLDivElement>(null);
  const itemRefs = useRef<(HTMLDivElement | null)[]>([]);

  // Most weeks never come close to filling a page, so this is usually a
  // no-op — but a rare heavy week (a holiday program, a baptism Sunday)
  // can run long enough to need a second page. Rather than let the
  // browser's own pagination slice whichever item happens to straddle the
  // boundary, this measures the actual rendered height of each item
  // (same width and font as what prints, since nothing here changes
  // between the on-screen preview and the print output) and finds the
  // first one that would cross the page boundary, so a real page break —
  // with a "continued" marker — can be forced right before it instead.
  const measure = useCallback(() => {
    const headerHeight = headerRef.current?.getBoundingClientRect().height ?? 0;
    let cumulative = headerHeight;
    let found: number | null = null;
    for (let i = 0; i < items.length; i++) {
      const height = itemRefs.current[i]?.getBoundingClientRect().height ?? 0;
      if (cumulative + height > PRINTABLE_HEIGHT_PX) {
        found = i;
        break;
      }
      cumulative += height;
    }
    setBreakBeforeIndex(found);
  }, [items]);

  // This view starts out `hidden` (see the wrapper below) until Preview is
  // opened, so measuring on mount would just read every height as zero —
  // re-measure once it's actually laid out on screen instead.
  useEffect(() => {
    if (previewing) measure();
  }, [previewing, measure]);

  // Printing can also be triggered without ever opening Preview (the iOS
  // standalone-mode reopened-tab flow below), in which case this view is
  // still `hidden` right up until the browser itself switches to print
  // media. `beforeprint` fires once that switch has happened, so this is
  // the first point it's safe to measure — done with flushSync so the
  // break marker it may add is actually in the DOM before the browser
  // paginates, not just scheduled.
  useEffect(() => {
    function onBeforePrint() {
      flushSync(() => measure());
    }
    window.addEventListener("beforeprint", onBeforePrint);
    return () => window.removeEventListener("beforeprint", onBeforePrint);
  }, [measure]);

  return (
    // 45rem (720px), not the old 42rem/max-w-2xl -- a US Letter page's
    // own 0.5in margins (globals.css @page) leave about 720px of actual
    // printable width, so the old cap was giving up ~48px of real page
    // width for no reason, forcing more wrapping than the paper needs.
    <div className="oos-print-page mx-auto max-w-[45rem]">
      <div ref={headerRef} className="mb-3 flex items-center gap-3">
        {/* A plain <img>, not next/image — this only ever renders for
            print/preview, where Next's lazy-loading and layout machinery
            buy nothing and just add a reason the logo might not be ready
            in time. */}
        <img src="/logo.png" alt="" className="h-10 w-10 flex-none rounded-full" />
        <p className="text-2xl font-bold">Order of Service</p>
        <p className="ml-auto text-sm font-semibold text-text-muted">{isoToMdy(date)}</p>
      </div>
      <div className="oos-print-bar mb-4 h-[9px] rounded-full" />
      {items.length === 0 ? (
        <p className="text-xl text-text-faint italic">Nothing here yet.</p>
      ) : (
        items.map((item, i) => (
          <div
            key={item.id}
            ref={(el) => {
              itemRefs.current[i] = el;
            }}
          >
            {i === breakBeforeIndex && (
              // No logo, no gradient bar — this only exists so a stray
              // second page still reads as "still this run sheet" instead
              // of a loose page of numbers with no context.
              <p className="oos-print-continuation mb-3 border-b border-border pb-2 text-sm font-semibold text-text-muted">
                Order of Service &middot; {isoToMdy(date)} &middot; continued
              </p>
            )}
            <PrintItem item={item} index={i + 1} isEven={i % 2 === 1} />
          </div>
        ))
      )}
    </div>
  );
}
