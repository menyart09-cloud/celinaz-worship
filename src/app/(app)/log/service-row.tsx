"use client";

import { useRef, useState, useTransition } from "react";
import { isoToMdy, todayIso } from "@/lib/dates";
import { SongChip } from "../_components/song-chip";
import { updateServiceAction, setSongDestinationAction, type EditedSong } from "./actions";
import type { ServiceWithSongs } from "@/lib/queries";

// Grows a textarea to fit whatever's typed into it instead of clipping long
// text behind a fixed row count — a ref so it also sizes correctly the
// instant a field opens for editing with existing long text already in it,
// not just as the person types.
function autoGrow(el: HTMLTextAreaElement | null) {
  if (!el) return;
  el.style.height = "auto";
  el.style.height = `${el.scrollHeight}px`;
}

// Free text, not a closed picker — a destination has to be typeable the
// first time it's ever used, before it's been on enough Sundays to make
// knownHeaders (which only surfaces what's already in rotation). The
// datalist is just a suggestion list on top of that, not the only options.
//
// Uncontrolled on purpose: a browser's native datalist popup filters its
// suggestions against whatever text is CURRENTLY in the box, so leaving
// "Worship" sitting there made the popup look like almost the whole list
// had vanished — it was only ever showing entries containing the word
// "Worship". Clearing the box on focus (and restoring it on blur if
// nothing new was typed) is what makes the popup show every known header
// again, the same full list the old dropdown always showed.
function DestinationInput({
  linkId,
  title,
  destination,
  onCommit,
}: {
  linkId: string;
  title: string;
  destination: string | null;
  onCommit: (linkId: string, destination: string) => void;
}) {
  const initial = destination?.trim() || "Worship";
  const inputRef = useRef<HTMLInputElement>(null);

  function handleFocus() {
    if (inputRef.current) inputRef.current.value = "";
  }

  function commit() {
    const el = inputRef.current;
    if (!el) return;
    const typed = el.value.trim();
    const finalValue = typed === "" ? initial : typed;
    el.value = finalValue;
    if (finalValue !== initial) onCommit(linkId, finalValue.toLowerCase() === "worship" ? "" : finalValue);
  }

  return (
    <input
      ref={inputRef}
      list="known-oos-headers"
      defaultValue={initial}
      onFocus={handleFocus}
      onBlur={commit}
      onKeyDown={(e) => {
        if (e.key === "Enter") {
          e.preventDefault();
          e.currentTarget.blur();
        }
      }}
      aria-label={`Where ${title} goes on the Order of Service`}
      title="Where this song goes when pulled into the Order of Service — type any label, or pick a recent one"
      className="ml-auto w-32 flex-none rounded-full border border-border-strong bg-surface-sunk px-2.5 py-0.5 text-xs text-text-muted"
    />
  );
}

export function ServiceRow({ service }: { service: ServiceWithSongs }) {
  const [editing, setEditing] = useState(false);
  const [pending, startTransition] = useTransition();
  const [sermon, setSermon] = useState(service.sermon ?? "");
  const [scripture, setScripture] = useState(service.scripture ?? "");
  const [note, setNote] = useState(service.note ?? "");
  const [personalNote, setPersonalNote] = useState(service.personalNote ?? "");
  const [songs, setSongs] = useState<EditedSong[]>(
    service.songs.map((s) => ({
      hymnNumber: s.hymnNumber,
      title: s.title,
      verses: s.verses ?? "",
      destination: s.destination ?? "",
    })),
  );

  const isFuture = service.date > todayIso();
  const isNoSongsNote = service.note && service.songs.length === 0 && !isFuture;

  function startEdit() {
    setSermon(service.sermon ?? "");
    setScripture(service.scripture ?? "");
    setNote(service.note ?? "");
    setPersonalNote(service.personalNote ?? "");
    setSongs(
      service.songs.map((s) => ({
        hymnNumber: s.hymnNumber,
        title: s.title,
        verses: s.verses ?? "",
        destination: s.destination ?? "",
      })),
    );
    setEditing(true);
  }

  function save() {
    startTransition(async () => {
      await updateServiceAction(service.id, { sermon, scripture, note, personalNote, songs });
      setEditing(false);
    });
  }

  function setDestination(linkId: string, destination: string) {
    startTransition(() => setSongDestinationAction(linkId, destination));
  }

  function updateSong(i: number, field: keyof EditedSong, value: string) {
    setSongs((prev) => prev.map((s, idx) => (idx === i ? { ...s, [field]: value } : s)));
  }

  function moveSong(i: number, direction: "up" | "down") {
    const target = direction === "up" ? i - 1 : i + 1;
    setSongs((prev) => {
      if (target < 0 || target >= prev.length) return prev;
      const next = [...prev];
      [next[i], next[target]] = [next[target], next[i]];
      return next;
    });
  }

  return (
    <div
      className={
        "flex flex-col border-t border-border first:border-t-0 md:grid md:grid-cols-[180px_100px_minmax(0,1.15fr)_minmax(0,1.5fr)] " +
        (editing ? "bg-accent-soft" : isNoSongsNote ? "bg-warn-soft" : "")
      }
    >
      <div className="flex flex-row items-center gap-2 p-3 md:border-l md:border-border md:flex-col md:items-start md:gap-1.5">
        <span className="font-mono-tab font-semibold whitespace-nowrap text-accent-strong">
          {isoToMdy(service.date)}
        </span>
        <button
          type="button"
          onClick={editing ? undefined : startEdit}
          aria-label={editing ? "Editing" : "Edit this service"}
          className={
            "flex h-7 w-7 flex-none items-center justify-center rounded border text-xs " +
            (editing
              ? "border-accent bg-accent-soft text-accent-strong"
              : "border-border-strong text-text-faint hover:border-accent hover:text-accent-strong")
          }
        >
          {editing ? "…" : "✎"}
        </button>
      </div>

      <div
        className={
          "p-3 md:order-first " + (!editing && !service.personalNote ? "hidden md:block" : "")
        }
      >
        {editing ? (
          <textarea
            ref={autoGrow}
            value={personalNote}
            onChange={(e) => {
              setPersonalNote(e.target.value);
              autoGrow(e.target);
            }}
            placeholder="Personal reminder (not shown in Order of Service)"
            rows={2}
            className="w-full resize-y rounded-md border border-border-strong bg-surface px-2 py-1 text-sm"
          />
        ) : service.personalNote ? (
          <div className="flex items-start gap-1.5 text-sm text-accent-strong">
            <span className="flex-none opacity-80">📌</span>
            <span className="min-w-0">{service.personalNote}</span>
          </div>
        ) : null}
      </div>

      <div className="p-3 md:border-l md:border-border">
        {editing ? (
          <div className="flex flex-col gap-1.5">
            <textarea
              ref={autoGrow}
              value={sermon}
              onChange={(e) => {
                setSermon(e.target.value);
                autoGrow(e.target);
              }}
              placeholder="Sermon title"
              rows={1}
              className="resize-y rounded-md border border-border-strong bg-surface px-2 py-1 text-sm"
            />
            <textarea
              ref={autoGrow}
              value={scripture}
              onChange={(e) => {
                setScripture(e.target.value);
                autoGrow(e.target);
              }}
              placeholder="Scripture (e.g. Luke 9:23-26)"
              rows={1}
              className="font-mono-tab resize-y rounded-md border border-border-strong bg-surface px-2 py-1 text-sm"
            />
            <textarea
              ref={autoGrow}
              value={note}
              onChange={(e) => {
                setNote(e.target.value);
                autoGrow(e.target);
              }}
              placeholder="Note (a cappella, no church, guest…)"
              rows={1}
              className="resize-y rounded-md border border-border-strong bg-surface px-2 py-1 text-sm"
            />
          </div>
        ) : (
          <>
            {service.sermon && <div className="font-semibold">{service.sermon}</div>}
            {service.scripture && (
              <span className="font-mono-tab mt-1 inline-block rounded-md border border-accent-soft-border bg-accent-soft px-1.5 py-0.5 text-xs text-accent-strong">
                {service.scripture}
              </span>
            )}
            {service.note && <div className="mt-1 text-sm text-text-muted italic">{service.note}</div>}
            {!service.sermon && !service.note && <span className="text-sm text-text-faint italic">—</span>}
          </>
        )}
      </div>

      <div className="p-3 md:border-l md:border-border">
        {editing ? (
          <div className="flex flex-col gap-2">
            {songs.map((s, i) => (
              <div key={i} className="flex flex-wrap items-center gap-1.5">
                <input
                  value={s.hymnNumber}
                  onChange={(e) => updateSong(i, "hymnNumber", e.target.value)}
                  placeholder="#"
                  className="font-mono-tab w-14 flex-none rounded-md border border-border-strong bg-surface px-2 py-1 text-center text-sm"
                />
                <input
                  value={s.title}
                  onChange={(e) => updateSong(i, "title", e.target.value)}
                  placeholder="Song title"
                  list="song-title-options"
                  className="min-w-[110px] flex-1 rounded-md border border-border-strong bg-surface px-2 py-1 text-sm"
                />
                <input
                  value={s.verses}
                  onChange={(e) => updateSong(i, "verses", e.target.value)}
                  placeholder="verses"
                  className="w-16 flex-none rounded-md border border-border-strong bg-surface px-2 py-1 text-sm"
                />
                <div className="flex flex-none flex-col">
                  <button
                    type="button"
                    onClick={() => moveSong(i, "up")}
                    disabled={i === 0}
                    aria-label="Move song up"
                    className="flex h-4 w-6 items-center justify-center text-xs text-text-faint hover:text-accent-strong disabled:opacity-30"
                  >
                    ▲
                  </button>
                  <button
                    type="button"
                    onClick={() => moveSong(i, "down")}
                    disabled={i === songs.length - 1}
                    aria-label="Move song down"
                    className="flex h-4 w-6 items-center justify-center text-xs text-text-faint hover:text-accent-strong disabled:opacity-30"
                  >
                    ▼
                  </button>
                </div>
                <button
                  type="button"
                  onClick={() => setSongs((prev) => prev.filter((_, idx) => idx !== i))}
                  aria-label="Remove song"
                  className="flex h-9 w-9 flex-none items-center justify-center rounded-md text-text-faint hover:bg-accent-soft hover:text-accent"
                >
                  ✕
                </button>
              </div>
            ))}
            <button
              type="button"
              onClick={() => setSongs((prev) => [...prev, { hymnNumber: "", title: "", verses: "", destination: "" }])}
              className="rounded-md border border-dashed border-border-strong px-3 py-1.5 text-sm font-semibold text-text-muted hover:border-accent hover:text-accent-strong"
            >
              + Add another song
            </button>
            <div className="mt-1 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setEditing(false)}
                className="rounded-md border border-border-strong px-3 py-1.5 text-sm font-semibold"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={save}
                disabled={pending}
                className="rounded-md border border-accent bg-accent px-3 py-1.5 text-sm font-semibold text-white disabled:opacity-60"
              >
                {pending ? "Saving…" : "Save"}
              </button>
            </div>
          </div>
        ) : service.songs.length ? (
          <div className="flex flex-col gap-1">
            {service.songs.map((s) => (
              <div key={s.linkId} className="flex flex-wrap items-baseline gap-2">
                <SongChip hymnNumber={s.hymnNumber} title={s.title} />
                {s.verses && (
                  <span className="font-mono-tab flex-none rounded-full border border-border bg-surface-sunk px-2 py-0.5 text-xs text-text-muted">
                    {s.verses}
                  </span>
                )}
                <DestinationInput linkId={s.linkId} title={s.title} destination={s.destination} onCommit={setDestination} />
              </div>
            ))}
          </div>
        ) : (
          <span className="text-sm text-text-faint italic">
            {isFuture ? "Nothing planned yet" : "No songs logged"}
          </span>
        )}
      </div>
    </div>
  );
}

