import type { Metadata } from "next";
import Link from "next/link";
import { Bot, Inbox } from "lucide-react";
import { prisma } from "@/lib/prisma";
import { getLifeSession } from "@/components/life/session";
import { EmptyState, PageHeader } from "@/components/life/page-header";
import { SafeMarkdown } from "@/components/life/safe-markdown";
import { formatDateRange, formatLifeDate, relativeDays } from "@/components/life/format";
import { getPending } from "@/lib/life/pending";
import { listDomains } from "@/lib/life/domains";
import { listThreads } from "@/lib/life/threads";
import {
  EVENT_TYPE_LABELS,
  REFLECTION_KIND_LABELS,
  THREAD_TYPE_LABELS,
  type EventType,
  type ReflectionKind,
  type ThreadType,
} from "@/lib/life/constants";
import { categoryLabel, contributionLabel } from "@/components/life/outcomes/outcome-display";
import { DISMISS_OUTCOME_HINT, DISMISS_OUTCOME_LABEL } from "@/components/life/outcomes/outcome-detail-sheet";
import { InterpretationActions, PendingActions } from "@/components/life/pending/pending-actions";
import { PendingOutcomeEditor } from "@/components/life/pending/pending-outcome-editor";
import { ProposalFields, type PatchContext } from "@/components/life/pending/proposal-fields";

export const metadata: Metadata = { title: "Waiting for you · Throughline" };

const ENTITY_LABELS: Record<string, string> = { thread: "thread", goal: "goal", outcome: "outcome", event: "life event" };

/** Columns a proposal may change, per record type. Anything else in a patch is shown as proposed only. */
const PROPOSAL_COLUMNS: Record<string, readonly string[]> = {
  thread: ["title", "description", "type", "status", "motivation", "significance", "desiredOutcomes", "currentFocus", "targetDate", "notes", "links", "visibility", "priority", "curriculumId"],
  goal: ["kind", "title", "successDescription", "targetValue", "baselineValue", "currentValue", "unit", "targetDate", "sortOrder", "status", "statusNote"],
  outcome: ["title", "description", "category", "occurredAt", "occurredEndAt", "datePrecision", "significance", "reflection", "status", "contribution", "impactValue", "impactUnit", "impactKind", "impactIsEstimate", "impactIsProjected", "visibility"],
  event: ["title", "description", "eventType", "timeframe", "startDate", "endDate", "datePrecision", "location", "people", "mediaLinks", "reflection", "visibility"],
};
/** Linked ids, read from their join tables. */
const PROPOSAL_RELATIONS: Record<string, Record<string, { relation: string; key: string }>> = {
  thread: { domainIds: { relation: "domains", key: "domainId" } },
  goal: {},
  outcome: {
    threadIds: { relation: "threads", key: "threadId" },
    domainIds: { relation: "domains", key: "domainId" },
    activityIds: { relation: "activities", key: "activityId" },
  },
  event: { threadIds: { relation: "threads", key: "threadId" }, domainIds: { relation: "domains", key: "domainId" } },
};

type ProposalRef = { entityType: string; entityId: string; patch: unknown };

/**
 * The current values of the fields each proposal would change, read with a select limited
 * to those fields. A record that no longer exists maps to null.
 */
async function loadCurrentValues(userId: string, proposals: ProposalRef[]) {
  const current = new Map<string, Record<string, unknown> | null>();
  for (const entityType of Object.keys(PROPOSAL_COLUMNS)) {
    const group = proposals.filter((proposal) => proposal.entityType === entityType);
    if (!group.length) continue;
    const fields = new Set<string>();
    for (const proposal of group) {
      if (proposal.patch && typeof proposal.patch === "object") Object.keys(proposal.patch).forEach((field) => fields.add(field));
    }
    const columns = PROPOSAL_COLUMNS[entityType];
    const relations = PROPOSAL_RELATIONS[entityType];
    const select: Record<string, unknown> = { id: true };
    for (const field of fields) {
      if (columns.includes(field)) select[field] = true;
      const relation = relations[field];
      if (relation) select[relation.relation] = { select: { [relation.key]: true } };
    }
    // Dates are shown with the record's own precision.
    if ((entityType === "outcome" || entityType === "event") && columns.includes("datePrecision")) select.datePrecision = true;
    const where = { userId, id: { in: group.map((proposal) => proposal.entityId) } };
    const delegate = {
      thread: prisma.lifeThread,
      goal: prisma.lifeGoal,
      outcome: prisma.lifeOutcome,
      event: prisma.lifeEvent,
    }[entityType] as unknown as { findMany: (args: { where: typeof where; select: Record<string, unknown> }) => Promise<Record<string, unknown>[]> };
    const rows = await delegate.findMany({ where, select });
    const byId = new Map(rows.map((row) => [String(row.id), row]));
    for (const proposal of group) {
      const row = byId.get(proposal.entityId);
      if (!row) {
        current.set(`${entityType}:${proposal.entityId}`, null);
        continue;
      }
      const values: Record<string, unknown> = { ...row };
      for (const [field, relation] of Object.entries(relations)) {
        const linked = row[relation.relation];
        if (Array.isArray(linked)) values[field] = linked.map((link) => (link as Record<string, unknown>)[relation.key]);
      }
      current.set(`${entityType}:${proposal.entityId}`, values);
    }
  }
  return current;
}

function Source({ label, at }: { label: string | null; at: Date }) {
  return (
    <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
      <Bot className="h-3 w-3" aria-hidden />
      {label ?? "An agent"} · {relativeDays(at)}
    </p>
  );
}

function Section({ id, title, note, children }: { id: string; title: string; note?: string; children: React.ReactNode }) {
  return (
    <section aria-labelledby={id} className="space-y-3">
      <div>
        <h2 id={id} className="font-mono text-sm font-semibold uppercase tracking-wide text-muted-foreground">
          {title}
        </h2>
        {note ? <p className="mt-1 text-xs text-muted-foreground">{note}</p> : null}
      </div>
      <ul className="space-y-3">{children}</ul>
    </section>
  );
}

function Item({ children }: { children: React.ReactNode }) {
  return <li className="space-y-3 rounded-lg border bg-card p-4">{children}</li>;
}

export default async function PendingPage() {
  const { actor, userId, timeZone } = await getLifeSession();
  const pending = await getPending(actor);
  const { outcomes, threads, events, interpretations, proposals, goals, domains: suggestedDomains } = pending;

  const ids = (type: string) => proposals.filter((proposal) => proposal.entityType === type).map((proposal) => proposal.entityId);
  const interpretationThreadIds = interpretations.map((item) => item.threadId).filter((id): id is string => !!id);
  const [domains, curriculums, threadRows, goalRows, outcomeRows, eventRows, outcomeDates, currentValues, threadOptions] = await Promise.all([
    listDomains(actor, { includeArchived: true }),
    prisma.curriculum.findMany({ where: { userId }, select: { id: true, name: true } }),
    prisma.lifeThread.findMany({
      where: { userId, id: { in: [...ids("thread"), ...interpretationThreadIds, ...goals.map((goal) => goal.threadId)] } },
      select: { id: true, title: true },
    }),
    prisma.lifeGoal.findMany({ where: { userId, id: { in: ids("goal") } }, select: { id: true, title: true, threadId: true } }),
    prisma.lifeOutcome.findMany({ where: { userId, id: { in: ids("outcome") } }, select: { id: true, title: true } }),
    prisma.lifeEvent.findMany({ where: { userId, id: { in: ids("event") } }, select: { id: true, title: true } }),
    // getPending does not return date precision for outcomes yet, so read it here.
    outcomes.length
      ? prisma.lifeOutcome.findMany({
          where: { userId, id: { in: outcomes.map((outcome) => outcome.id) } },
          select: { id: true, datePrecision: true, occurredEndAt: true },
        })
      : Promise.resolve([]),
    loadCurrentValues(userId, proposals),
    outcomes.length ? listThreads(actor, { includeArchived: true }, { limit: 100 }) : Promise.resolve(null),
  ]);
  const outcomeDateInfo = new Map(outcomeDates.map((row) => [row.id, row]));
  const sheetThreads = (threadOptions?.items ?? []).map((thread) => ({ id: thread.id, title: thread.title }));
  const sheetDomains = domains
    .filter((domain) => !domain.archived)
    .map((domain) => ({ id: domain.id, name: domain.name, color: domain.color, icon: domain.icon }));
  const threadTitles = new Map(threadRows.map((row) => [row.id, row.title]));
  const titles = new Map<string, string>([
    ...threadRows.map((row) => [`thread:${row.id}`, row.title] as const),
    ...goalRows.map((row) => [`goal:${row.id}`, row.title] as const),
    ...outcomeRows.map((row) => [`outcome:${row.id}`, row.title] as const),
    ...eventRows.map((row) => [`event:${row.id}`, row.title] as const),
  ]);
  const goalThread = new Map(goalRows.map((row) => [row.id, row.threadId]));
  const context: PatchContext = {
    timeZone,
    domainNames: new Map(domains.map((domain) => [domain.id, domain.name])),
    threadTitles,
    curriculumNames: new Map(curriculums.map((curriculum) => [curriculum.id, curriculum.name])),
  };

  const proposalHref = (entityType: string, entityId: string) => {
    if (entityType === "thread") return `/threads/${entityId}`;
    if (entityType === "goal") {
      const threadId = goalThread.get(entityId);
      return threadId ? `/threads/${threadId}` : null;
    }
    if (entityType === "outcome") return `/outcomes?open=${entityId}`;
    if (entityType === "event") return `/timeline?open=${entityId}`;
    return null;
  };

  return (
    <div className="mx-auto max-w-3xl px-4 py-8">
      <PageHeader
        title="Waiting for you"
        description="What your agents reported or suggested. Nothing here counts until you say so, and there is no rush."
      />

      {pending.counts.total === 0 ? (
        <EmptyState
          icon={<Inbox className="h-6 w-6" aria-hidden />}
          title="Nothing is waiting for you."
          description="When an agent reports an outcome or suggests a change, it will appear here for you to confirm, correct or set aside."
          action={
            <Link href="/" className="text-sm text-primary underline-offset-2 hover:underline">
              Back to Overview
            </Link>
          }
        />
      ) : (
        <div className="space-y-10">
          {outcomes.length ? (
            <Section id="pending-outcomes" title="Reported outcomes" note="Confirm what happened. Verify when the evidence backs it up.">
              {outcomes.map((outcome) => (
                <Item key={outcome.id}>
                  <div className="space-y-1">
                    <h3 className="font-medium [overflow-wrap:anywhere]">
                      <Link href={`/outcomes?open=${outcome.id}`} className="underline-offset-2 hover:underline">
                        {outcome.title}
                      </Link>
                    </h3>
                    <p className="text-xs text-muted-foreground">
                      {formatDateRange(
                        outcome.occurredAt,
                        outcomeDateInfo.get(outcome.id)?.occurredEndAt ?? null,
                        timeZone,
                        outcomeDateInfo.get(outcome.id)?.datePrecision ?? "day",
                      )}{" "}
                      · {categoryLabel(outcome.category)} · {contributionLabel(outcome.contribution)}
                      {outcome.evidenceCount ? ` · ${outcome.evidenceCount} ${outcome.evidenceCount === 1 ? "piece" : "pieces"} of evidence` : " · No evidence attached"}
                      {outcome.corroborations > 0 ? ` · Reported ${outcome.corroborations + 1} times` : ""}
                    </p>
                    {outcome.description ? <p className="whitespace-pre-wrap break-words text-sm text-muted-foreground">{outcome.description}</p> : null}
                    <Source label={outcome.sourceLabel} at={outcome.createdAt} />
                  </div>
                  <PendingActions
                    entityType="outcome"
                    id={outcome.id}
                    title={outcome.title}
                    buttons={[
                      { action: "confirm", label: "Confirm", success: "Confirmed", variant: "default" },
                      ...(outcome.evidenceCount > 0
                        ? [{ action: "verify" as const, label: "Verify", success: "Verified", hint: "Verify: you have checked the evidence and it holds up." }]
                        : []),
                      {
                        action: "dismiss",
                        label: DISMISS_OUTCOME_LABEL,
                        success: "Dismissed",
                        variant: "ghost",
                        hint: `${DISMISS_OUTCOME_LABEL}: ${DISMISS_OUTCOME_HINT.charAt(0).toLowerCase()}${DISMISS_OUTCOME_HINT.slice(1)}`,
                      },
                    ]}
                    extra={<PendingOutcomeEditor id={outcome.id} threads={sheetThreads} domains={sheetDomains} timeZone={timeZone} />}
                  />
                </Item>
              ))}
            </Section>
          ) : null}

          {threads.length ? (
            <Section id="pending-threads" title="Suggested threads">
              {threads.map((thread) => (
                <Item key={thread.id}>
                  <div className="space-y-1">
                    <h3 className="font-medium [overflow-wrap:anywhere]">
                      <Link href={`/threads/${thread.id}`} className="underline-offset-2 hover:underline">
                        {thread.title}
                      </Link>
                    </h3>
                    <p className="text-xs text-muted-foreground">{THREAD_TYPE_LABELS[thread.type as ThreadType] ?? thread.type}</p>
                    {thread.description ? <p className="whitespace-pre-wrap break-words text-sm text-muted-foreground">{thread.description}</p> : null}
                    <Source label={thread.sourceLabel} at={thread.createdAt} />
                  </div>
                  <PendingActions
                    entityType="thread"
                    id={thread.id}
                    title={thread.title}
                    buttons={[
                      { action: "confirm", label: "Confirm", success: "Thread kept", variant: "default" },
                      { action: "dismiss", label: "Dismiss", success: "Dismissed", variant: "ghost" },
                    ]}
                  />
                </Item>
              ))}
            </Section>
          ) : null}

          {events.length ? (
            <Section id="pending-events" title="Suggested life events">
              {events.map((event) => (
                <Item key={event.id}>
                  <div className="space-y-1">
                    <h3 className="font-medium [overflow-wrap:anywhere]">
                      <Link href={`/timeline?open=${event.id}`} className="underline-offset-2 hover:underline">
                        {event.title}
                      </Link>
                    </h3>
                    <p className="text-xs text-muted-foreground">
                      {event.timeframe === "planned" ? "Planned · " : ""}
                      {EVENT_TYPE_LABELS[event.eventType as EventType] ?? event.eventType} ·{" "}
                      {formatLifeDate(event.startDate, timeZone, event.datePrecision)}
                    </p>
                    <Source label={event.sourceLabel} at={event.createdAt} />
                  </div>
                  <PendingActions
                    entityType="event"
                    id={event.id}
                    title={event.title}
                    buttons={[
                      { action: "confirm", label: "Confirm", success: "Event kept", variant: "default" },
                      { action: "dismiss", label: "Dismiss", success: "Dismissed", variant: "ghost" },
                    ]}
                  />
                </Item>
              ))}
            </Section>
          ) : null}

          {goals.length ? (
            <Section id="pending-goals" title="Suggested goals">
              {goals.map((goal) => (
                <Item key={goal.id}>
                  <div className="space-y-1">
                    <h3 className="font-medium [overflow-wrap:anywhere]">
                      <Link href={`/threads/${goal.threadId}`} className="underline-offset-2 hover:underline">
                        {goal.title}
                      </Link>
                    </h3>
                    <p className="text-xs text-muted-foreground">
                      {goal.kind === "milestone" ? "Milestone" : "Goal"}
                      {threadTitles.get(goal.threadId) ? ` · ${threadTitles.get(goal.threadId)}` : ""}
                      {goal.targetDate ? ` · ${formatLifeDate(goal.targetDate, timeZone, "day")}` : ""}
                    </p>
                    <Source label={goal.sourceLabel} at={goal.createdAt} />
                  </div>
                  <PendingActions
                    entityType="goal"
                    id={goal.id}
                    title={goal.title}
                    buttons={[
                      { action: "confirm", label: "Confirm", success: "Goal kept", variant: "default" },
                      { action: "dismiss", label: "Dismiss", success: "Dismissed", variant: "ghost" },
                    ]}
                  />
                </Item>
              ))}
            </Section>
          ) : null}

          {suggestedDomains.length ? (
            <Section id="pending-domains" title="Suggested domains">
              {suggestedDomains.map((domain) => (
                <Item key={domain.id}>
                  <div className="space-y-1">
                    <h3 className="font-medium [overflow-wrap:anywhere]">
                      {domain.icon ? <span aria-hidden="true">{domain.icon} </span> : null}
                      {domain.name}
                    </h3>
                    {domain.description ? (
                      <p className="whitespace-pre-wrap break-words text-sm text-muted-foreground">{domain.description}</p>
                    ) : null}
                    <Source label={domain.sourceLabel} at={domain.createdAt} />
                  </div>
                  <PendingActions
                    entityType="domain"
                    id={domain.id}
                    title={domain.name}
                    buttons={[
                      { action: "confirm", label: "Confirm", success: "Domain kept", variant: "default" },
                      { action: "dismiss", label: "Dismiss", success: "Dismissed", variant: "ghost" },
                    ]}
                  />
                </Item>
              ))}
            </Section>
          ) : null}

          {interpretations.length ? (
            <Section id="pending-interpretations" title="Interpretations" note="An agent's reading of your life, not your words. Keep, correct or dismiss each one.">
              {interpretations.map((item) => (
                <Item key={item.id}>
                  <div className="space-y-2">
                    <p className="text-xs text-muted-foreground">
                      {REFLECTION_KIND_LABELS[item.kind as ReflectionKind] ?? item.kind}
                      {item.threadId && threadTitles.get(item.threadId) ? (
                        <>
                          {" · "}
                          <Link href={`/threads/${item.threadId}`} className="underline-offset-2 hover:underline">
                            {threadTitles.get(item.threadId)}
                          </Link>
                        </>
                      ) : null}
                    </p>
                    <blockquote className="border-l-2 border-primary/40 pl-3">
                      <SafeMarkdown>{item.body}</SafeMarkdown>
                    </blockquote>
                    <Source label={item.sourceLabel} at={item.createdAt} />
                  </div>
                  <InterpretationActions id={item.id} />
                </Item>
              ))}
            </Section>
          ) : null}

          {proposals.length ? (
            <Section id="pending-proposals" title="Proposed changes" note="Accepting applies the change exactly as shown.">
              {proposals.map((proposal) => {
                const title = titles.get(`${proposal.entityType}:${proposal.entityId}`);
                const href = proposalHref(proposal.entityType, proposal.entityId);
                const noun = ENTITY_LABELS[proposal.entityType] ?? proposal.entityType;
                return (
                  <Item key={proposal.id}>
                    <div className="space-y-2">
                      <h3 className="font-medium [overflow-wrap:anywhere]">
                        Change to the {noun}{" "}
                        {title ? (
                          href ? (
                            <Link href={href} className="underline-offset-2 hover:underline">
                              “{title}”
                            </Link>
                          ) : (
                            <>“{title}”</>
                          )
                        ) : (
                          <span className="text-muted-foreground">(no longer exists)</span>
                        )}
                      </h3>
                      <ProposalFields
                        patch={proposal.patch}
                        context={context}
                        current={currentValues.get(`${proposal.entityType}:${proposal.entityId}`)}
                      />
                      {proposal.reason ? (
                        <p className="text-sm">
                          <span className="text-muted-foreground">Reason given: </span>
                          <span className="whitespace-pre-wrap break-words">{proposal.reason}</span>
                        </p>
                      ) : null}
                      <Source label={proposal.sourceLabel} at={proposal.createdAt} />
                    </div>
                    <PendingActions
                      entityType="proposal"
                      id={proposal.id}
                      title={title ?? noun}
                      buttons={[
                        { action: "accept", label: "Accept", success: "Change applied", variant: "default" },
                        { action: "reject", label: "Reject", success: "Change declined", variant: "ghost" },
                      ]}
                    />
                  </Item>
                );
              })}
            </Section>
          ) : null}
        </div>
      )}
    </div>
  );
}
