import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { cache } from "react";
import { ArrowLeft, History } from "lucide-react";
import { prisma } from "@/lib/prisma";
import { ApiError } from "@/lib/api/errors";
import { getLifeSession } from "@/components/life/session";
import { AuthorBadge, SourceBadge, ThreadStatusBadge, VisibilityBadge } from "@/components/life/badges";
import { SafeMarkdown } from "@/components/life/safe-markdown";
import { formatLifeDate, formatMinutes, relativeDays } from "@/components/life/format";
import { getThreadDetail, listThreads } from "@/lib/life/threads";
import { listDomains } from "@/lib/life/domains";
import {
  ACTIVITY_CLASSIFICATION_LABELS,
  REFLECTION_KIND_LABELS,
  VISIBILITIES,
  type ActivityClassification,
  type ReflectionKind,
  type Visibility,
} from "@/lib/life/constants";
import { ThreadEditorProvider } from "@/components/life/threads/detail/thread-editor";
import { EditableField } from "@/components/life/threads/detail/editable-field";
import {
  DeleteThreadButton,
  ProposedBanner,
  StatusControl,
  ThreadTitle,
} from "@/components/life/threads/detail/thread-header";
import {
  CurriculumControl,
  DomainsControl,
  LinksControl,
  PriorityControl,
  TargetDateControl,
  TypeControl,
  VisibilityControl,
} from "@/components/life/threads/detail/thread-settings";
import { parseLinks } from "@/components/life/threads/links";
import { GoalsSection } from "@/components/life/threads/detail/goals-section";
import {
  DeleteRecordButton,
  LogActivityDialog,
  ReflectionForm,
} from "@/components/life/threads/detail/activity-and-reflection";
import { describeChange, fieldLabel } from "@/components/life/threads/labels";
import { ThreadEvents, ThreadOutcomes } from "@/components/life/threads/detail/thread-records";
import { THREAD_SECTION_LIMIT } from "@/components/life/shared-labels";
import type { DomainLike } from "@/components/life/threads/domain-chip";

type PageProps = { params: Promise<{ id: string }> };

/** Shared by the metadata and the page within one request. */
const loadDetail = cache(async (id: string) => {
  const { actor, userId, timeZone, settings } = await getLifeSession();
  try {
    const detail = await getThreadDetail(actor, id);
    return { actor, userId, timeZone, settings, detail };
  } catch (error) {
    if (error instanceof ApiError && error.code === "NOT_FOUND") notFound();
    throw error;
  }
});

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { id } = await params;
  const { detail } = await loadDetail(id);
  return { title: `${detail.thread.title} · Throughline` };
}

export default async function ThreadPage({ params }: PageProps) {
  const { id } = await params;
  const { actor, userId, timeZone, settings, detail } = await loadDetail(id);
  const { thread, goals, outcomes, activities, events, reflections, history } = detail;

  const agentReflectionIds = reflections.filter((reflection) => reflection.authorType === "agent").map((reflection) => reflection.id);
  const [domains, curriculums, threadList, outcomeDates, reflectionReviews] = await Promise.all([
    listDomains(actor, { includeArchived: true }),
    prisma.curriculum.findMany({ where: { userId }, select: { id: true, name: true }, orderBy: { name: "asc" } }),
    listThreads(actor, { includeArchived: true }, { limit: 100 }),
    // getThreadDetail leaves out date precision and end dates for outcomes, so read them here.
    outcomes.length
      ? prisma.lifeOutcome.findMany({
          where: { userId, id: { in: outcomes.map((outcome) => outcome.id) } },
          select: { id: true, datePrecision: true, occurredEndAt: true },
        })
      : Promise.resolve([]),
    // Likewise whether each agent interpretation has been looked at.
    agentReflectionIds.length
      ? prisma.lifeReflection.findMany({ where: { userId, id: { in: agentReflectionIds } }, select: { id: true, reviewedAt: true, status: true } })
      : Promise.resolve([]),
  ]);
  const outcomeDateInfo = new Map(outcomeDates.map((row) => [row.id, row]));
  const reflectionReview = new Map(reflectionReviews.map((row) => [row.id, row]));
  const threadOptions = threadList.items.map((item) => ({ id: item.id, title: item.title }));
  // Make sure this thread can be picked even when it sits beyond the first page of threads.
  if (!threadOptions.some((option) => option.id === thread.id)) threadOptions.unshift({ id: thread.id, title: thread.title });
  const sheetDomains = domains
    .filter((domain) => !domain.archived)
    .map((domain) => ({ id: domain.id, name: domain.name, color: domain.color, icon: domain.icon }));
  const outcomeRows = outcomes.map((outcome) => ({
    id: outcome.id,
    title: outcome.title,
    status: outcome.status,
    contribution: outcome.contribution,
    occurredAt: new Date(outcome.occurredAt).toISOString(),
    occurredEndAt: outcomeDateInfo.get(outcome.id)?.occurredEndAt?.toISOString() ?? null,
    datePrecision: outcomeDateInfo.get(outcome.id)?.datePrecision ?? "day",
  }));
  const eventRows = events.map((event) => ({
    id: event.id,
    title: event.title,
    eventType: event.eventType,
    timeframe: event.timeframe,
    startDate: new Date(event.startDate).toISOString(),
    datePrecision: event.datePrecision,
  }));
  // Archived domains stay selectable only where this thread already uses them.
  const domainOptions: DomainLike[] = domains.filter((domain) => !domain.archived || thread.domainIds.includes(domain.id));
  const visibility = (VISIBILITIES.includes(thread.visibility as Visibility) ? thread.visibility : "standard") as Visibility;
  const links = parseLinks(thread.links);

  return (
    <ThreadEditorProvider threadId={thread.id} version={thread.version}>
      <div className="mx-auto max-w-6xl px-4 py-8">
        <Link
          href="/threads"
          className="mb-4 inline-flex items-center gap-1 rounded-md text-sm text-muted-foreground outline-none hover:text-foreground focus-visible:ring-[3px] focus-visible:ring-ring/50"
        >
          <ArrowLeft className="h-3 w-3" aria-hidden /> Threads
        </Link>

        {thread.confirmation !== "confirmed" ? (
          <ProposedBanner threadId={thread.id} sourceLabel={thread.source.label} dismissed={thread.confirmation === "dismissed"} />
        ) : null}

        <header className="mb-8 space-y-3">
          <ThreadTitle title={thread.title} />
          <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
            <ThreadStatusBadge status={thread.status} />
            <VisibilityBadge visibility={thread.visibility} />
            <SourceBadge source={thread.source} />
            <span>Started {formatLifeDate(thread.createdAt, timeZone)}</span>
            {thread.lastMeaningfulAt ? <span>· Last noted {relativeDays(thread.lastMeaningfulAt)}</span> : null}
          </div>
        </header>

        <div className="grid gap-10 lg:grid-cols-[minmax(0,1fr)_18rem]">
          <div className="min-w-0 space-y-10">
            <section aria-label="About this thread" className="space-y-5">
              <EditableField
                field="currentFocus"
                label="Current focus"
                value={thread.currentFocus}
                placeholder="What has your attention in this thread right now?"
                maxLength={500}
                emptyLabel="Add what has your attention right now"
                displayClassName="text-base"
              />
              <EditableField
                field="description"
                label="Description"
                value={thread.description}
                multiline
                placeholder="What is this thread about?"
                maxLength={4000}
              />
              <div className="grid gap-5 md:grid-cols-2">
                <EditableField
                  field="motivation"
                  label="Motivation"
                  value={thread.motivation}
                  multiline
                  placeholder="What draws you to it?"
                  maxLength={2000}
                />
                <EditableField
                  field="significance"
                  label="Why it matters"
                  value={thread.significance}
                  multiline
                  placeholder="What it means in the bigger picture of your life"
                  maxLength={2000}
                />
              </div>
              <EditableField
                field="desiredOutcomes"
                label="Hoped-for outcomes"
                value={thread.desiredOutcomes}
                multiline
                placeholder="What you would love to come of it, if anything"
                maxLength={2000}
              />
              <EditableField
                field="notes"
                label="Notes"
                value={thread.notes}
                multiline
                markdown
                rows={8}
                placeholder="Anything worth keeping. Markdown works here."
                maxLength={20_000}
                hint="Markdown works here."
              />
            </section>

            <GoalsSection goals={goals} threadId={thread.id} timeZone={timeZone} />

            <section aria-labelledby="activity-heading" className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 id="activity-heading" className="font-mono text-base font-semibold">
                    Activity
                  </h2>
                  <p className="text-xs text-muted-foreground">Time spent, whether or not it led anywhere.</p>
                </div>
                <LogActivityDialog
                  threadId={thread.id}
                  timeZone={timeZone}
                  visibility={visibility}
                  aiUsageEnabled={settings.aiUsageEnabled}
                />
              </div>
              {activities.length ? (
                <ul className="divide-y rounded-lg border">
                  {activities.map((activity) => (
                    <li key={activity.id} className="flex items-start justify-between gap-3 p-3 text-sm">
                      <div className="min-w-0">
                        <p className="[overflow-wrap:anywhere]">{activity.summary}</p>
                        <p className="mt-0.5 text-xs text-muted-foreground">
                          {formatLifeDate(activity.occurredAt, timeZone)}
                          {activity.humanMinutes !== null ? ` · ${formatMinutes(activity.humanMinutes)}` : ""}
                          {settings.aiUsageEnabled && activity.classification !== "unclassified"
                            ? ` · ${ACTIVITY_CLASSIFICATION_LABELS[activity.classification as ActivityClassification] ?? activity.classification}`
                            : ""}
                        </p>
                      </div>
                      <DeleteRecordButton kind="activity" id={activity.id} label={activity.summary} />
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-sm text-muted-foreground">Nothing logged here yet.</p>
              )}
              {activities.length >= THREAD_SECTION_LIMIT ? (
                <p className="text-xs text-muted-foreground">Showing the latest {THREAD_SECTION_LIMIT}.</p>
              ) : null}
            </section>

            <section aria-labelledby="reflections-heading" className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 id="reflections-heading" className="font-mono text-base font-semibold">
                  Reflections
                </h2>
              </div>
              <ReflectionForm threadId={thread.id} visibility={visibility} />
              {reflections.length ? (
                <ul className="space-y-3">
                  {reflections.map((reflection) => (
                    <li key={reflection.id} className="rounded-lg border bg-card p-4">
                      <div className="mb-2 flex items-start justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
                          <AuthorBadge authorType={reflection.authorType} label={reflection.sourceLabel} />
                          <span>{REFLECTION_KIND_LABELS[reflection.kind as ReflectionKind] ?? reflection.kind}</span>
                          <span>· {formatLifeDate(reflection.createdAt, timeZone)}</span>
                        </div>
                        <DeleteRecordButton kind="reflection" id={reflection.id} label={reflection.body} />
                      </div>
                      <SafeMarkdown>{reflection.body}</SafeMarkdown>
                      {reflection.authorType === "agent" ? (
                        <p className="mt-2 text-xs text-muted-foreground">
                          An agent&apos;s interpretation, not your words.
                          {/* Only interpretations nobody has looked at yet wait in Waiting for you. */}
                          {reflectionReview.get(reflection.id)?.reviewedAt === null &&
                          reflectionReview.get(reflection.id)?.status === "active" ? (
                            <>
                              {" "}
                              <Link href="/pending" className="text-primary underline-offset-2 hover:underline">
                                Keep, correct or dismiss it
                              </Link>
                            </>
                          ) : null}
                        </p>
                      ) : null}
                    </li>
                  ))}
                </ul>
              ) : null}
              {reflections.length >= THREAD_SECTION_LIMIT ? (
                <p className="text-xs text-muted-foreground">Showing the latest {THREAD_SECTION_LIMIT}.</p>
              ) : null}
            </section>

            <ThreadOutcomes outcomes={outcomeRows} threadId={thread.id} threads={threadOptions} domains={sheetDomains} timeZone={timeZone} />

            <ThreadEvents events={eventRows} threadId={thread.id} threads={threadOptions} domains={sheetDomains} timeZone={timeZone} />
          </div>

          <aside className="space-y-6" aria-label="Thread details">
            <div className="space-y-5 rounded-lg border bg-card p-4">
              <StatusControl status={thread.status} />
              <TypeControl type={thread.type} />
              <DomainsControl key={`domains-${thread.domainIds.join(",")}`} domains={domainOptions} selected={thread.domainIds} />
              <TargetDateControl
                key={`target-${thread.targetDate ? new Date(thread.targetDate).toISOString() : ""}`}
                targetDate={thread.targetDate}
                timeZone={timeZone}
              />
              <PriorityControl priority={thread.priority} />
              <VisibilityControl visibility={thread.visibility} />
              <CurriculumControl curriculum={thread.curriculum} curriculums={curriculums} />
              <LinksControl links={links} />
            </div>

            <section aria-labelledby="history-heading" className="space-y-3">
              <h2 id="history-heading" className="flex items-center gap-2 font-mono text-sm font-semibold">
                <History className="h-4 w-4 text-muted-foreground" aria-hidden />
                History
              </h2>
              {history.length ? (
                <ol className="space-y-3 border-l pl-4">
                  {history.map((change) => {
                    const fields = Array.isArray(change.fields) ? change.fields.filter((item): item is string => typeof item === "string") : [];
                    return (
                      <li key={change.id} className="text-xs">
                        <p className="font-medium text-foreground">{describeChange(change.action)}</p>
                        {fields.length && change.action !== "created" ? (
                          <p className="text-muted-foreground">{fields.map(fieldLabel).join(", ")}</p>
                        ) : null}
                        {change.summary ? <p className="mt-0.5 italic text-muted-foreground">“{change.summary}”</p> : null}
                        <p className="text-muted-foreground">
                          {change.actorType === "agent" ? (change.actorLabel ?? "An agent") : "You"} ·{" "}
                          <time dateTime={new Date(change.createdAt).toISOString()}>{formatLifeDate(change.createdAt, timeZone)}</time>
                        </p>
                      </li>
                    );
                  })}
                </ol>
              ) : (
                <p className="text-xs text-muted-foreground">No changes recorded yet.</p>
              )}
            </section>

            <div className="border-t pt-4">
              <DeleteThreadButton threadId={thread.id} title={thread.title} />
            </div>
          </aside>
        </div>
      </div>
    </ThreadEditorProvider>
  );
}
