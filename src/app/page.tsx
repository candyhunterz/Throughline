import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, CalendarDays, Flag, GraduationCap, Inbox, Leaf, Moon, Spool, Sprout } from "lucide-react";
import { prisma } from "@/lib/prisma";
import { getLifeSession } from "@/components/life/session";
import { EmptyState, PageHeader } from "@/components/life/page-header";
import { ThreadStatusBadge } from "@/components/life/badges";
import { formatDateRange, formatLifeDate, formatMinutes, relativeDays } from "@/components/life/format";
import { listThreads } from "@/lib/life/threads";
import { listDomains } from "@/lib/life/domains";
import { listOutcomes } from "@/lib/life/outcomes";
import { listEvents } from "@/lib/life/records";
import { getPending } from "@/lib/life/pending";
import { getPeriodSummary } from "@/lib/life/insights";
import { startOfZonedDay } from "@/lib/life/time";
import { CURRENT_THREAD_STATUSES } from "@/lib/life/constants";
import { contributionLabel } from "@/components/life/outcomes/outcome-display";
import { CreateThreadDialog } from "@/components/life/threads/create-thread-dialog";
import { SeedDomainsButton } from "@/components/life/threads/seed-domains-button";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Overview · Throughline" };

const YEAR_MS = 365 * 86_400_000;

function plural(count: number, one: string, many = `${one}s`) {
  return `${count} ${count === 1 ? one : many}`;
}

/**
 * Your own time across the week's activities, as far as it is known. Activities without a
 * time are counted separately, never as zero.
 */
function activityTime(activities: { count: number; humanMinutes: number | null; humanMinutesUnknownCount: number }) {
  if (activities.humanMinutes === null) return activities.count === 1 ? ", time not noted" : ", times not noted";
  const unknown = activities.humanMinutesUnknownCount;
  return `, ${formatMinutes(activities.humanMinutes)} of your time where known${unknown ? `, ${unknown} without a time` : ""}`;
}

export default async function OverviewPage() {
  const { actor, userId, timeZone, settings } = await getLifeSession();
  const now = new Date();
  const today = startOfZonedDay(now, timeZone);
  const inAYear = new Date(now.getTime() + YEAR_MS);

  const [current, resting, anyThread, domains, week, recentOutcomes, planned, goals, pending, curriculums] = await Promise.all([
    listThreads(actor, { status: CURRENT_THREAD_STATUSES }, { limit: 100 }),
    listThreads(actor, { status: ["paused"] }, { limit: 100 }),
    listThreads(actor, { includeArchived: true }, { limit: 1 }),
    listDomains(actor),
    getPeriodSummary(actor, "weekly", now),
    listOutcomes(actor, { status: ["confirmed", "verified"] }, { limit: 5 }),
    listEvents(actor, { timeframe: "planned", from: today, to: inAYear }, { limit: 50 }),
    prisma.lifeGoal.findMany({
      where: {
        userId,
        status: "open",
        targetDate: { gte: today, lt: inAYear },
        thread: { status: { notIn: ["archived", "completed"] }, confirmation: { not: "dismissed" } },
      },
      orderBy: { targetDate: "asc" },
      take: 5,
      select: { id: true, title: true, kind: true, targetDate: true, threadId: true, thread: { select: { title: true } } },
    }),
    getPending(actor),
    prisma.curriculum.findMany({ where: { userId }, select: { id: true, name: true }, orderBy: { name: "asc" } }),
  ]);

  const currentThreads = current.items.filter((thread) => thread.confirmation !== "dismissed");
  const restingThreads = resting.items.filter((thread) => thread.confirmation !== "dismissed");
  const firstRun = anyThread.items.length === 0;
  const learningMinutes = week.learning?.minutesLogged ?? 0;
  const learningTopics = week.learning?.topicsCompleted ?? 0;
  const createDialogProps = { domains, curriculums, timeZone };

  if (firstRun) {
    return (
      <div className="mx-auto max-w-4xl px-4 py-8">
        <PageHeader title="Overview" description="A life remembered, not a life scored." />
        <EmptyState
          icon={<Leaf className="h-6 w-6" aria-hidden />}
          title="Welcome. Let’s start small."
          description={
            domains.length
              ? "Add a first thread: something that is part of your life right now. A title is enough; the rest can come later, or never."
              : "Throughline keeps a quiet record of what runs through your life. You can begin with a few broad domains to group things, then add a first thread. A title is enough."
          }
          action={
            <div className="flex flex-wrap justify-center gap-2">
              {domains.length === 0 ? <SeedDomainsButton /> : null}
              <CreateThreadDialog {...createDialogProps} label="Add a first thread" variant={domains.length ? "default" : "outline"} />
            </div>
          }
        />
        {domains.length ? (
          <p className="mt-4 text-center text-xs text-muted-foreground">
            You have {plural(domains.length, "domain")}.{" "}
            <Link href="/threads/domains" className="text-primary underline-offset-2 hover:underline">
              Adjust them
            </Link>
          </p>
        ) : null}
        <LearningLink
          curriculumCount={curriculums.length}
          minutes={learningMinutes}
          topics={learningTopics}
          className="mt-8"
        />
      </div>
    );
  }

  const comingUp = [
    ...planned.items.map((event) => ({
      key: `event-${event.id}`,
      at: new Date(event.startDate).getTime(),
      label: event.title,
      when: formatLifeDate(event.startDate, timeZone, event.datePrecision),
      kind: "Planned",
      href: null as string | null,
      context: null as string | null,
    })),
    ...goals.map((goal) => ({
      key: `goal-${goal.id}`,
      at: goal.targetDate ? goal.targetDate.getTime() : now.getTime(),
      label: goal.title,
      when: formatLifeDate(goal.targetDate, timeZone),
      kind: goal.kind === "milestone" ? "Milestone" : "Goal",
      href: `/threads/${goal.threadId}` as string | null,
      context: goal.thread.title as string | null,
    })),
  ]
    .sort((a, b) => a.at - b.at)
    .slice(0, 6);

  const weekRange = formatDateRange(week.start, new Date(new Date(week.end).getTime() - 1), timeZone);
  const weekLines = [
    week.outcomes.accomplished.length ? `${plural(week.outcomes.accomplished.length, "outcome")} noted` : null,
    week.activities.count ? `${plural(week.activities.count, "activity", "activities")} logged${activityTime(week.activities)}` : null,
    week.events.happened.length ? `${plural(week.events.happened.length, "life event")} remembered` : null,
    week.reflections.yours.length ? `${plural(week.reflections.yours.length, "reflection")} written` : null,
    week.threads.started.length ? `${plural(week.threads.started.length, "thread")} started` : null,
    week.goals.length ? `${plural(week.goals.length, "goal")} changed status` : null,
    learningMinutes ? `${formatMinutes(learningMinutes)} of learning` : null,
  ].filter((line): line is string => !!line);

  const waiting = [
    pending.counts.outcomes ? plural(pending.counts.outcomes, "reported outcome") : null,
    pending.counts.threads ? plural(pending.counts.threads, "suggested thread") : null,
    pending.counts.events ? plural(pending.counts.events, "suggested event") : null,
    pending.counts.interpretations ? plural(pending.counts.interpretations, "interpretation") : null,
    pending.counts.proposals ? plural(pending.counts.proposals, "proposed change") : null,
  ].filter(Boolean);

  return (
    <div className="mx-auto max-w-6xl px-4 py-8">
      <PageHeader
        title="Overview"
        description="A life remembered, not a life scored."
        actions={<CreateThreadDialog {...createDialogProps} />}
      />

      {pending.counts.total > 0 ? (
        <section
          aria-labelledby="waiting-heading"
          className="mb-8 flex flex-col gap-3 rounded-lg border border-primary/30 bg-primary/5 p-4 sm:flex-row sm:items-center sm:justify-between"
        >
          <div className="flex items-start gap-3">
            <Inbox className="mt-0.5 h-5 w-5 shrink-0 text-primary" aria-hidden />
            <div>
              <h2 id="waiting-heading" className="font-medium">
                Waiting for you
              </h2>
              <p className="text-sm text-muted-foreground">{waiting.join(", ")}. Look whenever it suits you.</p>
            </div>
          </div>
          <Link
            href="/pending"
            className="inline-flex items-center gap-1 self-start rounded-md text-sm font-medium text-primary outline-none underline-offset-2 hover:underline focus-visible:ring-[3px] focus-visible:ring-ring/50 sm:self-auto"
          >
            Have a look <ArrowRight className="h-3.5 w-3.5" aria-hidden />
          </Link>
        </section>
      ) : null}

      <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="min-w-0 space-y-8">
          <Panel id="current-heading" icon={<Spool className="h-4 w-4" aria-hidden />} title="In your life now" more={{ href: "/threads", label: "All threads" }}>
            {currentThreads.length ? (
              <ul className="divide-y rounded-lg border">
                {currentThreads.slice(0, 8).map((thread) => (
                  <li key={thread.id}>
                    <Link
                      href={`/threads/${thread.id}`}
                      className="flex flex-col gap-1 p-3 outline-none transition-colors hover:bg-accent/40 focus-visible:bg-accent/40 focus-visible:ring-[3px] focus-visible:ring-inset focus-visible:ring-ring/50 sm:flex-row sm:items-center sm:justify-between sm:gap-4"
                    >
                      <span className="min-w-0">
                        <span className="block font-medium break-words">{thread.title}</span>
                        {thread.currentFocus ? (
                          <span className="block text-sm text-muted-foreground break-words">{thread.currentFocus}</span>
                        ) : null}
                      </span>
                      <span className="flex shrink-0 items-center gap-2 text-xs text-muted-foreground">
                        {thread.confirmation === "proposed" ? <span className="text-amber-700 dark:text-amber-300">Suggested</span> : null}
                        <ThreadStatusBadge status={thread.status} />
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            ) : (
              <div className="rounded-lg border border-dashed p-6 text-center">
                <p className="text-sm text-muted-foreground">Nothing is marked as current right now. That can be a good place to be.</p>
                <div className="mt-3 flex justify-center">
                  <CreateThreadDialog {...createDialogProps} label="Add a thread" variant="outline" />
                </div>
              </div>
            )}
            {currentThreads.length > 8 ? (
              <p className="mt-2 text-xs text-muted-foreground">And {plural(currentThreads.length - 8, "more thread")}.</p>
            ) : null}
          </Panel>

          <Panel id="outcomes-heading" icon={<Sprout className="h-4 w-4" aria-hidden />} title="What came of it lately" more={{ href: "/outcomes", label: "Outcomes" }}>
            {recentOutcomes.items.length ? (
              <ul className="space-y-2">
                {recentOutcomes.items.map((outcome) => (
                  <li
                    key={outcome.id}
                    className="flex flex-col gap-0.5 rounded-lg border bg-card p-3 sm:flex-row sm:items-baseline sm:justify-between sm:gap-4"
                  >
                    <span className="min-w-0 break-words text-sm">{outcome.title}</span>
                    <span className="shrink-0 text-xs text-muted-foreground">
                      {formatLifeDate(outcome.occurredAt, timeZone, outcome.datePrecision)}
                      {outcome.contribution !== "human"
                        ? ` · ${contributionLabel(outcome.contribution)}`
                        : ""}
                    </span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-muted-foreground">
                No confirmed outcomes yet. When something comes of a thread, like a finished piece, a decision or a first, it can be noted
                here.
              </p>
            )}
          </Panel>
        </div>

        <div className="space-y-8">
          <Panel id="week-heading" icon={<CalendarDays className="h-4 w-4" aria-hidden />} title="This week" more={{ href: "/reviews", label: "Reviews" }}>
            <div className="rounded-lg border bg-card p-4">
              <p className="mb-2 text-xs text-muted-foreground">{weekRange}</p>
              {week.quiet || weekLines.length === 0 ? (
                <p className="text-sm text-muted-foreground">{week.quietNote ?? "A quiet week so far. Nothing here needs catching up."}</p>
              ) : (
                <ul className="space-y-1 text-sm">
                  {weekLines.map((line) => (
                    <li key={line}>{line}</li>
                  ))}
                </ul>
              )}
              {week.outcomes.accomplished.length ? (
                <ul className="mt-3 space-y-1 border-t pt-3 text-xs text-muted-foreground" aria-label="Outcomes this week">
                  {week.outcomes.accomplished.slice(0, 3).map((outcome) => (
                    <li key={outcome.id} className="break-words">
                      {outcome.title}
                    </li>
                  ))}
                </ul>
              ) : null}
            </div>
          </Panel>

          {comingUp.length ? (
            <Panel id="coming-heading" icon={<Flag className="h-4 w-4" aria-hidden />} title="Coming up" more={{ href: "/timeline", label: "Timeline" }}>
              <ul className="space-y-2">
                {comingUp.map((item) => (
                  <li key={item.key} className="rounded-lg border bg-card p-3 text-sm">
                    <p className="text-xs text-muted-foreground">
                      {item.when} · {item.kind}
                    </p>
                    <p className="break-words">{item.label}</p>
                    {item.href && item.context ? (
                      <Link href={item.href} className="text-xs text-primary underline-offset-2 hover:underline">
                        {item.context}
                      </Link>
                    ) : null}
                  </li>
                ))}
              </ul>
            </Panel>
          ) : null}

          {week.resting.threads.length || restingThreads.length ? (
            <Panel id="resting-heading" icon={<Moon className="h-4 w-4" aria-hidden />} title="Resting and quiet">
              <div className="space-y-3 rounded-lg border bg-card p-4 text-sm">
                {week.resting.threads.length ? (
                  <div className="space-y-2">
                    <p className="text-xs text-muted-foreground">
                      Nothing noted on these for {settings.inactiveThreadDays} days or more. That is fine. Pick one up, let it rest, or let
                      it go, whenever you like.
                    </p>
                    <ul className="space-y-1">
                      {week.resting.threads.slice(0, 5).map((thread) => (
                        <li key={thread.id} className="flex items-baseline justify-between gap-3">
                          <Link href={`/threads/${thread.id}`} className="min-w-0 truncate underline-offset-2 hover:underline">
                            {thread.title}
                          </Link>
                          <span className="shrink-0 text-xs text-muted-foreground">
                            {thread.lastMeaningfulAt ? `noted ${relativeDays(thread.lastMeaningfulAt)}` : `added ${relativeDays(thread.createdAt)}`}
                          </span>
                        </li>
                      ))}
                    </ul>
                  </div>
                ) : null}
                {restingThreads.length ? (
                  <p className={cn("text-xs text-muted-foreground", week.resting.threads.length > 0 && "border-t pt-3")}>
                    {plural(restingThreads.length, "thread")} resting by choice.{" "}
                    <Link href="/threads?status=paused" className="text-primary underline-offset-2 hover:underline">
                      See them
                    </Link>
                  </p>
                ) : null}
              </div>
            </Panel>
          ) : null}

          <LearningLink curriculumCount={curriculums.length} minutes={learningMinutes} topics={learningTopics} />
        </div>
      </div>
    </div>
  );
}

function Panel({
  id,
  icon,
  title,
  more,
  children,
}: {
  id: string;
  icon: React.ReactNode;
  title: string;
  more?: { href: string; label: string };
  children: React.ReactNode;
}) {
  return (
    <section aria-labelledby={id}>
      <div className="mb-3 flex items-center justify-between gap-2">
        <h2 id={id} className="flex items-center gap-2 font-mono text-sm font-semibold uppercase tracking-wide text-muted-foreground">
          <span className="text-primary">{icon}</span>
          {title}
        </h2>
        {more ? (
          <Link
            href={more.href}
            className="rounded-md text-xs text-muted-foreground outline-none underline-offset-2 hover:text-foreground hover:underline focus-visible:ring-[3px] focus-visible:ring-ring/50"
          >
            {more.label}
          </Link>
        ) : null}
      </div>
      {children}
    </section>
  );
}

function LearningLink({
  curriculumCount,
  minutes,
  topics,
  className,
}: {
  curriculumCount: number;
  minutes: number;
  topics: number;
  className?: string;
}) {
  const detail =
    curriculumCount === 0
      ? "Curriculums, schedules and resources live here."
      : minutes || topics
        ? [minutes ? `${formatMinutes(minutes)} logged this week` : null, topics ? `${plural(topics, "topic")} completed` : null]
            .filter(Boolean)
            .join(" · ")
        : `${plural(curriculumCount, "curriculum")}. Nothing logged this week, and that is fine.`;
  return (
    <Link
      href="/learning"
      className={cn(
        "flex items-center justify-between gap-3 rounded-lg border bg-card p-4 outline-none transition-colors hover:border-primary/40 focus-visible:ring-[3px] focus-visible:ring-ring/50",
        className,
      )}
    >
      <span className="flex items-start gap-3">
        <GraduationCap className="mt-0.5 h-5 w-5 shrink-0 text-primary" aria-hidden />
        <span>
          <span className="block font-medium">Learning</span>
          <span className="block text-sm text-muted-foreground">{detail}</span>
        </span>
      </span>
      <ArrowRight className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden />
    </Link>
  );
}
