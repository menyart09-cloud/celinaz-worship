"use client";

import { useEffect } from "react";
import { useRouter, useSearchParams } from "next/navigation";

// Mirrors the admin editor's print handling (handlePrint in oos-editor.tsx):
// on iOS, a home-screen-installed app has no browser chrome at all, so
// window.print() silently no-ops there and there's no browser menu to print
// from either. Reopening this page in an actual Safari tab (window.open
// escapes standalone mode) with ?autoprint=1 lets the effect below fire the
// print dialog once it loads there.
export function PrintButton({ date }: { date: string }) {
  const router = useRouter();
  const searchParams = useSearchParams();

  useEffect(() => {
    if (searchParams.get("autoprint") !== "1") return;
    window.print();
    router.replace(`/team/order-of-service?date=${encodeURIComponent(date)}`, { scroll: false });
  }, [searchParams, date, router]);

  function handlePrint() {
    const isStandalone =
      window.matchMedia("(display-mode: standalone)").matches ||
      (window.navigator as unknown as { standalone?: boolean }).standalone === true;
    if (isStandalone) {
      window.open(`/team/order-of-service?date=${encodeURIComponent(date)}&autoprint=1`, "_blank");
    } else {
      window.print();
    }
  }

  return (
    <button
      type="button"
      onClick={handlePrint}
      className="rounded-lg border border-accent bg-accent px-3 py-1.5 text-sm font-semibold text-white hover:bg-accent-strong"
    >
      🖨 Print
    </button>
  );
}
