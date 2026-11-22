import { auth } from "@/auth";
import { findRosterIdByName } from "@/lib/team-roster";
import { getPraiseTeamDates, getPraiseTeamRosterNames } from "@/lib/praise-team/queries";
import { PraiseTeamGrid } from "./praise-team-grid";
import { AdminMobilePraiseTeam } from "./admin-mobile-praise-team";
import { MyAvailability } from "./my-availability";

export const dynamic = "force-dynamic";

export default async function PraiseTeamPage() {
  const [dates, roster, session] = await Promise.all([getPraiseTeamDates(), getPraiseTeamRosterNames(), auth()]);
  const myRosterId = session?.user?.name ? await findRosterIdByName(session.user.name) : null;

  return (
    <div>
      <h2 className="text-lg font-bold">Praise Team</h2>
      <p className="mt-0.5 max-w-2xl text-sm text-text-muted">
        Add a date, then add whoever&rsquo;s singing — there&rsquo;s no fixed slots like Sound Booth, just
        a list of singers for each date. Click a name to remove them.
      </p>
      <MyAvailability dates={dates} myRosterId={myRosterId} />
      <div className="hidden md:block">
        <PraiseTeamGrid dates={dates} roster={roster} />
      </div>
      <div className="md:hidden">
        <AdminMobilePraiseTeam dates={dates} roster={roster} />
      </div>
    </div>
  );
}
