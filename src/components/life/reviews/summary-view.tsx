import Link from "next/link";
import { BookOpen, CalendarHeart, Feather, Footprints, GitBranch, Leaf, Moon, Sparkles, Sprout } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { AuthorBadge, OutcomeStatusBadge } from "@/components/life/badges";
import { SafeMarkdown } from "@/components/life/safe-markdown";
import { formatLifeDate, formatMinutes, relativeDays } from "@/components/life/format";
import {
  ACTIVITY_CLASSIFICATION_LABELS,
  REFLECTION_KIND_LABELS,
  THREAD_STATUS_LABELS,
  type ActivityClassification,
  type ReflectionKind,
  type ThreadStatus,
} from "@/lib/life/constants";
import type { getPeriodSummary } from "@/lib/life/insights";
import type { listActivities } from "@/lib/life/records";
import { categoryLabel, ContributionBadge } from "@/components/life/outcomes/outcome-display";
import { eventTypeLabel } from "@/components/life/timeline/event-type";
import { goalStatusLabel } from "@/components/life/threads/labels";

type Summary = Awaited<ReturnType<typeof getPeriodSummary>>;
type Activity = Awaited<ReturnType<typeof listActivities>>["items"][number];

function Section({
  icon: Icon,
  title,
  children,
  count,
}: {
  icon: typeof Sprout;
  title: string;
  children: React.ReactNode;
  count?: number;
}) {
  return (
    <section className="rounded-lg border bg-card p-4" aria-label={title}>
      <h3 className="mb-3 flex items-center gap-2 font-mono text-sm font-semibold">
        <Icon className="h-4 w-4 text-primary" aria-hidden />
        {title}
        {count !== undefined && count > 0 ? <span className="font-sans text-xs font-normal text-muted-foreground">({count})</span> : null}
      </h3>
      {children}
    </section>
  );
}

function Quiet({ children }: { children: React.ReactNode }) {
  return <p className="text-sm text-muted-foreground">{children}</p>;
}

function threadLink(id: string, title: string) {
  return (
    <Link href={`/threads/${id}`} className="text-primary underline-offset-2 hover:underline">
      {title}
    </Link>
  );
}

export function SummaryView({
  summary,
  activities,
  activitiesHasMore,
  timeZone,
  noun,
}: {
  summary: Summary;
  activities: Activity[];
  activitiesHasMore: boolean;
  timeZone: string;
  noun: string;
}) {
  const { outcomes, events, reflections, threads, learning } = summary;
  const knownMinutes = summary.activities.humanMinutes;

  return (
    <div className="space-y-4">
      {summary.quietNote ? (
        <div className="flex gap-3 rounded-lg border border-dashed p-4 text-sm" role="status">
          <Moon className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden />
          <p>{summary.quietNote}</p>
        </div>
      ) : null}

      <div className="grid gap-4 lg:grid-cols-2">
        <Section icon={Sprout} title="What came of it">
          {outcomes.accomplished.length ? (
            <ul className="space-y-2 text-sm">
              {outcomes.accomplished.map((outcome) => (
                <li key={outcome.id} className="flex flex-wrap items-center gap-x-2 gap-y-1">
                  <span className="font-medium [overflow-wrap:anywhere]">{outcome.title}</span>
                  <span className="text-xs text-muted-foreground">
                    {formatLifeDate(outcome.occurredAt, timeZone, (outcome as { datePrecision?: string }).datePrecision)} ·{" "}
                    {categoryLabel(outcome.category)}
                  </span>
                  <ContributionBadge contribution={outcome.contribution} />
                </li>
              ))}
            </ul>
          ) : (
            <Quiet>Nothing noted as having come of this {noun}.</Quiet>
          )}
          {outcomes.planned.length ? (
            <p className="mt-3 text-xs text-muted-foreground">
              Also planned for this {noun}: {outcomes.planned.map((outcome) => outcome.title).join(", ")}.
            </p>
          ) : null}
        </Section>

        <Section icon={Sparkles} title="Reported by agents, waiting for you" count={outcomes.reported.length}>
          {outcomes.reported.length ? (
            <>
              <ul className="space-y-2 text-sm">
                {outcomes.reported.map((outcome) => (
                  <li key={outcome.id} className="flex flex-wrap items-center gap-x-2 gap-y-1">
                    <span>{outcome.title}</span>
                    <OutcomeStatusBadge status={outcome.status} />
                  </li>
                ))}
              </ul>
              <p className="mt-3 text-xs text-muted-foreground">
                These are claims until you confirm them.{" "}
                <Link href="/outcomes?status=reported" className="text-primary underline-offset-2 hover:underline">
                  Look at them in Outcomes
                </Link>
                .
              </p>
            </>
          ) : (
            <Quiet>No unconfirmed claims for this {noun}.</Quiet>
          )}
        </Section>

        <Section icon={Footprints} title="Activities" count={summary.activities.count}>
          {summary.activities.count ? (
            <div className="space-y-3 text-sm">
              <p>
                {summary.activities.count} {summary.activities.count === 1 ? "activity" : "activities"}.{" "}
                {knownMinutes !== null ? (
                  <>
                    Your own time where known: <strong>{formatMinutes(knownMinutes)}</strong>
                    {summary.activities.humanMinutesEstimatedCount ? " (some estimated)" : ""}.
                  </>
                ) : (
                  <>Your own time: unknown.</>
                )}{" "}
                {summary.activities.humanMinutesUnknownCount && knownMinutes !== null
                  ? `${summary.activities.humanMinutesUnknownCount} without a time.`
                  : ""}
              </p>
              <ul className="space-y-1.5">
                {activities.map((activity) => (
                  <li key={activity.id} className="flex flex-wrap items-baseline justify-between gap-x-3">
                    <span className="min-w-0">{activity.summary}</span>
                    <span className="text-xs text-muted-foreground">
                      {formatLifeDate(activity.occurredAt, timeZone)} ·{" "}
                      {activity.effort.humanMinutes !== null
                        ? `${formatMinutes(activity.effort.humanMinutes)}${activity.effort.humanMinutesEstimate ? " (est.)" : ""}`
                        : "time unknown"}{" "}
                      {activity.classification !== "unclassified"
                        ? `· ${ACTIVITY_CLASSIFICATION_LABELS[activity.classification as ActivityClassification] ?? "Not said"}`
                        : ""}
                    </span>
                  </li>
                ))}
              </ul>
              {activitiesHasMore ? <p className="text-xs text-muted-foreground">Showing the most recent {activities.length}.</p> : null}
            </div>
          ) : (
            <Quiet>No activities recorded.</Quiet>
          )}
        </Section>

        <Section icon={CalendarHeart} title="Life events" count={events.happened.length}>
          {events.happened.length || events.planned.length ? (
            <ul className="space-y-1.5 text-sm">
              {events.happened.map((event) => (
                <li key={event.id} className="flex flex-wrap items-center gap-x-2">
                  <span className="font-medium">{event.title}</span>
                  <span className="text-xs text-muted-foreground">
                    {formatLifeDate(event.startDate, timeZone, event.datePrecision)} · {eventTypeLabel(event.eventType)}
                  </span>
                </li>
              ))}
              {events.planned.map((event) => (
                <li key={event.id} className="flex flex-wrap items-center gap-x-2 text-muted-foreground">
                  <span>{event.title}</span>
                  <Badge variant="outline" className="border-dashed text-xs font-normal">
                    Planned
                  </Badge>
                </li>
              ))}
            </ul>
          ) : (
            <Quiet>No life events in this {noun}.</Quiet>
          )}
        </Section>
      </div>

      <Section icon={Feather} title="Reflections">
        {reflections.yours.length || reflections.agentInterpretations.length ? (
          <div className="grid gap-4 md:grid-cols-2">
            <div className="space-y-3">
              <h4 className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Your words</h4>
              {reflections.yours.length ? (
                reflections.yours.map((reflection) => (
                  <figure key={reflection.id} className="space-y-1 border-l-2 border-primary/40 pl-3">
                    <SafeMarkdown>{reflection.body}</SafeMarkdown>
                    <figcaption className="text-xs text-muted-foreground">
                      {REFLECTION_KIND_LABELS[reflection.kind as ReflectionKind] ?? reflection.kind} ·{" "}
                      {formatLifeDate(reflection.createdAt, timeZone)}
                    </figcaption>
                  </figure>
                ))
              ) : (
                <Quiet>None written this {noun}.</Quiet>
              )}
            </div>
            <div className="space-y-3">
              <h4 className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Agent interpretations</h4>
              {reflections.agentInterpretations.length ? (
                reflections.agentInterpretations.map((reflection) => (
                  <figure key={reflection.id} className="space-y-1 border-l-2 border-dashed pl-3 text-muted-foreground">
                    <SafeMarkdown>{reflection.body}</SafeMarkdown>
                    <figcaption className="flex items-center gap-2 text-xs">
                      <AuthorBadge authorType="agent" />
                      {formatLifeDate(reflection.createdAt, timeZone)}
                    </figcaption>
                  </figure>
                ))
              ) : (
                <Quiet>None.</Quiet>
              )}
            </div>
          </div>
        ) : (
          <Quiet>No reflections in this {noun}.</Quiet>
        )}
      </Section>

      <div className="grid gap-4 lg:grid-cols-2">
        <Section icon={GitBranch} title="Threads and goals">
          {threads.started.length || threads.statusChanges.length || summary.goals.length ? (
            <ul className="space-y-1.5 text-sm">
              {threads.started.map((thread) => (
                <li key={`started-${thread.id}`}>Began {threadLink(thread.id, thread.title)}</li>
              ))}
              {threads.statusChanges.map((change) =>
                change ? (
                  <li key={`status-${change.id}-${String(change.at)}`}>
                    {threadLink(change.id, change.title)} became{" "}
                    {(THREAD_STATUS_LABELS[change.status as ThreadStatus] ?? change.status).toLowerCase()}
                  </li>
                ) : null,
              )}
              {summary.goals.map((goal) =>
                goal ? (
                  <li key={`goal-${goal.id}-${String(goal.at)}`}>
                    Goal “{goal.title}” is now {goalStatusLabel(goal.status).toLowerCase()}
                  </li>
                ) : null,
              )}
            </ul>
          ) : (
            <Quiet>No threads began or changed.</Quiet>
          )}
        </Section>

        <Section icon={BookOpen} title="Learning">
          {learning && (learning.minutesLogged || learning.topicsCompleted) ? (
            <div className="space-y-1 text-sm">
              <p>
                {formatMinutes(learning.minutesLogged)} logged across {learning.curriculumsTouched}{" "}
                {learning.curriculumsTouched === 1 ? "curriculum" : "curriculums"}.
              </p>
              <p>
                {learning.topicsCompleted} {learning.topicsCompleted === 1 ? "topic" : "topics"} completed
                <span className="text-muted-foreground"> (approximate)</span>.
              </p>
            </div>
          ) : (
            <Quiet>No learning logged this {noun}.</Quiet>
          )}
        </Section>
      </div>

      {summary.resting.threads.length ? (
        <Section icon={Leaf} title="Resting threads">
          <p className="mb-3 text-sm text-muted-foreground">{summary.resting.note}</p>
          <ul className="flex flex-wrap gap-x-4 gap-y-1.5 text-sm">
            {summary.resting.threads.map((thread) => (
              <li key={thread.id}>
                {threadLink(thread.id, thread.title)}{" "}
                <span className="text-xs text-muted-foreground">
                  {thread.lastMeaningfulAt ? `last touched ${relativeDays(thread.lastMeaningfulAt)}` : "nothing recorded yet"}
                </span>
              </li>
            ))}
          </ul>
        </Section>
      ) : null}

      {summary.aiUsage ? (
        <p className="text-xs text-muted-foreground">
          AI-assisted effort for this {noun} is described on the{" "}
          <Link href="/ai-usage" className="text-primary underline-offset-2 hover:underline">
            AI usage
          </Link>{" "}
          page.
        </p>
      ) : null}
    </div>
  );
}
