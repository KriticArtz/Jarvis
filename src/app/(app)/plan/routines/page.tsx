import type { Metadata } from "next";
import { requireOnboardedUser } from "@/lib/auth";
import { getCommitments, getGoals } from "@/lib/data/queries";
import { resolvePersonalization } from "@/lib/personalization";
import { describeTarget } from "@/lib/progress";
import { Card, CardHeader, PageHeader } from "@/components/ui/card";
import { CommitmentsEditor } from "@/components/schedule/commitments-editor";
import { ScheduleForm } from "@/components/schedule/schedule-form";
import { PlanNav } from "@/components/plan/plan-nav";
import Link from "next/link";

export const metadata: Metadata = { title: "Routines" };

/** Recurring structure: the daily rhythm, fixed commitments the planner never moves, and recurring goals. */
export default async function RoutinesPage() {
  const { supabase, userId, profile } = await requireOnboardedUser();
  const [commitments, goals] = await Promise.all([getCommitments(supabase, userId), getGoals(supabase, userId, ["active"])]);
  const { assistantName } = resolvePersonalization(profile);
  const recurring = goals.filter((g) => g.goal_type === "recurring");
  return (
    <>
      <PlanNav />
      <PageHeader title="Routines" subtitle={`The recurring shape of your week. ${assistantName} plans around it.`} />
      <div className="flex flex-col gap-5">
        <Card>
          <CardHeader title="Recurring commitments" subtitle="Classes, work, pickups, standing meetings: never scheduled over." />
          <CommitmentsEditor commitments={commitments} />
        </Card>
        <Card>
          <CardHeader title="Recurring goals" subtitle="Habits with a weekly or daily rhythm. Plan my day makes room for them." />
          {recurring.length ? (
            <ul className="divide-y divide-hairline">
              {recurring.map((g) => (
                <li key={g.id}>
                  <Link href={`/goals/${g.id}`} className="flex items-center justify-between gap-3 py-3 hover:text-accent">
                    <span className="font-medium">{g.title}</span>
                    <span className="text-[13px] text-muted">{describeTarget(g)}</span>
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-[14px] text-muted">
              No recurring goals yet. <Link href="/goals?new=1" className="font-medium text-foreground underline underline-offset-4">Add one</Link>, like reading 20 minutes a day.
            </p>
          )}
        </Card>
        <Card id="rhythm">
          <CardHeader title="Daily rhythm" subtitle="Wake, sleep and work hours." />
          <ScheduleForm profile={profile} />
        </Card>
      </div>
    </>
  );
}
