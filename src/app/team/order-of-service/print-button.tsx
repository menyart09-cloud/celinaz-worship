"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import type { OosItemWithSongs } from "@/lib/queries";
import { buildOrderOfServicePdf } from "../../(app)/order-of-service/oos-editor";

function noopSubscribe() {
  return () => {};
}

// Same feature-detection as the admin editor's PDF menu — only offer
// "Share" where the Web Share API actually supports files.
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

function pdfFileName(date: string) {
  return `order-of-service-${date}.pdf`;
}

// The direct Print button turned out not to work at all for at least one
// team member on Mac + iPhone Safari, and there's no way to test that
// combination from here to find out why. A generated PDF sidesteps the
// question entirely — it doesn't depend on window.print() or on whatever
// chromeless/installed-app state a phone or Mac happens to be in, and
// sharing a PDF on iOS opens the system share sheet, which itself has its
// own "Print" action — so this gives a path to an actual printed page even
// if the Print button's OS print dialog never shows up at all.
export function PrintButton({ date, items }: { date: string; items: OosItemWithSongs[] }) {
  const [printStatus, setPrintStatus] = useState<"idle" | "tapped" | "error">("idle");
  const [pdfMenuOpen, setPdfMenuOpen] = useState(false);
  const [pdfBlob, setPdfBlob] = useState<Blob | null>(null);
  const [pdfGenerating, setPdfGenerating] = useState(false);
  const canShareFiles = useSyncExternalStore(noopSubscribe, getCanShareFiles, getServerCanShareFiles);
  const pdfMenuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!pdfMenuOpen) return;
    function onDocClick(e: MouseEvent) {
      if (pdfMenuRef.current?.contains(e.target as Node)) return;
      setPdfMenuOpen(false);
    }
    document.addEventListener("mousedown", onDocClick);
    return () => document.removeEventListener("mousedown", onDocClick);
  }, [pdfMenuOpen]);

  function handlePrintClick() {
    setPrintStatus("tapped");
    try {
      window.print();
    } catch {
      setPrintStatus("error");
      return;
    }
    setTimeout(() => setPrintStatus("idle"), 3000);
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
    a.download = pdfFileName(date);
    a.click();
    URL.revokeObjectURL(url);
    setPdfMenuOpen(false);
  }

  async function handleSharePdf() {
    if (!pdfBlob) return;
    const file = new File([pdfBlob], pdfFileName(date), { type: "application/pdf" });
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
    <div className="flex flex-col items-end gap-1">
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={handlePrintClick}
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
                  💬 Share / Print via Messages
                </button>
              )}
            </div>
          )}
        </div>
      </div>
      {printStatus === "tapped" && <span className="text-xs font-semibold text-good">Opening print dialog…</span>}
      {printStatus === "error" && <span className="text-xs font-semibold text-declined">Printing isn&rsquo;t working on this device — try Create PDF instead.</span>}
    </div>
  );
}
