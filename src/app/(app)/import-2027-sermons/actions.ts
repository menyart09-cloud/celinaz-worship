"use server";

import { revalidatePath } from "next/cache";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { services } from "@/db/schema";

// One-time: the Spring 2027 "Grace That Changes Us" sermon schedule, from
// the printed planning sheet. No dedicated Speaker field exists, so a
// speaker only shows up in Note when it isn't Pastor Jeff, and the
// Communion/Baptism tag goes in Note too, matching that field's own
// example ("e.g. Communion Sunday"). The four still-undecided Sundays are
// created with Sermon/Scripture left blank, ready to fill in later.
const SCHEDULE: { date: string; sermon: string | null; scripture: string | null; note: string | null }[] = [
  { date: "2026-12-27", sermon: "God Came Near", scripture: "John 1:1–18", note: null },
  { date: "2027-01-03", sermon: "Raised to Walk in New Life", scripture: "Romans 6:1–11", note: "Baptism & Communion" },
  { date: "2027-01-10", sermon: "A Word We Can Build On", scripture: "Nehemiah 8:1–12", note: null },
  { date: "2027-01-17", sermon: "The Grace That Comes Looking for Us", scripture: "Luke 15:1–7", note: null },
  { date: "2027-01-24", sermon: "A People Sent in Jesus' Name", scripture: "Acts 2:42–47", note: null },
  { date: "2027-01-31", sermon: null, scripture: null, note: "Youth Sunday — title TBD. Speaker: Pastor John Davis" },
  { date: "2027-02-07", sermon: "A Place at the Table", scripture: "1 Corinthians 11:23–26", note: "Communion" },
  { date: "2027-02-14", sermon: "Come Home to the Father", scripture: "Luke 15:11–32", note: null },
  { date: "2027-02-21", sermon: "What Jesus Has Done for Us", scripture: "Isaiah 52:13–53:12", note: null },
  { date: "2027-02-28", sermon: "Life in the Spirit", scripture: "Romans 8:1–17", note: null },
  { date: "2027-03-07", sermon: "Holy Through and Through", scripture: "1 Thessalonians 5:23–24", note: "Communion" },
  { date: "2027-03-14", sermon: null, scripture: null, note: "Guest Message — title TBD. Speaker: Guest speaker TBD" },
  { date: "2027-03-21", sermon: null, scripture: null, note: "Palm Sunday — title TBD" },
  { date: "2027-03-28", sermon: null, scripture: null, note: "Easter Sunday — title TBD" },
  { date: "2027-04-04", sermon: "Praying for One Another", scripture: "James 5:13–16", note: "Communion" },
  { date: "2027-04-11", sermon: "Living in Resurrection Hope", scripture: "Daniel 12:1–3", note: null },
];

export type ImportResult = { imported: string[]; skipped: string[] } | null;

export async function importSermonScheduleAction(): Promise<ImportResult> {
  const imported: string[] = [];
  const skipped: string[] = [];

  // Never overwrites or removes a date that's already in the Service Log —
  // checked one at a time, same as the ordinary Add Service form does.
  for (const row of SCHEDULE) {
    const existing = await db.query.services.findFirst({ where: eq(services.date, row.date) });
    if (existing) {
      skipped.push(row.date);
      continue;
    }
    await db.insert(services).values(row);
    imported.push(row.date);
  }

  revalidatePath("/log");
  return { imported, skipped };
}
