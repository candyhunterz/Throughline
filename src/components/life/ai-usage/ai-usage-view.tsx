import Link from "next/link";
import { Info } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import { formatMinutes } from "@/components/life/format";
import {
  ACTIVITY_CLASSIFICATIONS,
  ACTIVITY_CLASSIFICATION_DESCRIPTIONS,
  ACTIVITY_CLASSIFICATION_LABELS,
  type ActivityClassification,
} from "@/lib/life/constants";
import type { getAiUsage } from "@/lib/life/insights";
import { impactKindLabel } from "@/components/life/outcomes/outcome-display";

type Usage = Awaited<ReturnType<typeof getAiUsage>>;

const ALLOCATED = ["production", "optimization", "exploration"] as const;

const BAR_TONE: Record<ActivityClassification, string> = {
  production: "bg-primary",
  optimization: "bg-sky-500/80",
  exploration: "bg-violet-500/80",
  enjoyment: "bg-pink-500/70",
  unclassified: "bg-muted-foreground/40",
};

const numberFormat = new Intl.NumberFormat("en");
const compactFormat = new Intl.NumberFormat("en", { notation: "compact", maximumFractionDigits: 1 });

function known(value: number | null, format: (value: number) => string) {
  return value === null ? <span className="text-muted-foreground">Unknown</span> : format(value);
}

function Measure({ label, children, note }: { label: string; children: React.ReactNode; note?: string }) {
  return (
    <div className="min-w-0">
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="font-mono text-sm font-medium">{children}</dd>
      {note ? <dd className="text-xs text-muted-foreground">{note}</dd> : null}
    </div>
  );
}

function ShareBar({ value, tone, label }: { value: number; tone: string; label: string }) {
  return (
    <div className="h-2 w-full overflow-hidden rounded-full bg-muted" role="img" aria-label={`${label}: ${value}%`}>
      <div className={cn("h-full rounded-full", tone)} style={{ width: `${Math.max(0, Math.min(100, value))}%` }} />
    </div>
  );
}

export function AiUsageView({ usage, noun }: { usage: Usage; noun: string }) {
  const rows = ACTIVITY_CLASSIFICATIONS.map((key) => ({ key, ...usage.byClassification[key] }));
  const totalActivities = rows.reduce((sum, row) => sum + row.activities, 0);
  const maxActivities = Math.max(1, ...rows.map((row) => row.activities));

  return (
    <div className="space-y-8">
      <aside className="flex gap-3 rounded-lg border bg-muted/30 p-4 text-sm" aria-label="How to read this page">
        <Info className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden />
        <ul className="space-y-1 text-muted-foreground">
          {usage.notes.map((note) => (
            <li key={note}>{note}</li>
          ))}
          <li>This describes how AI-assisted effort was spent, nothing more.</li>
        </ul>
      </aside>

      <section aria-labelledby="by-classification">
        <h2 id="by-classification" className="mb-1 font-mono text-lg font-semibold">
          By kind of effort
        </h2>
        <p className="mb-4 text-sm text-muted-foreground">
          {totalActivities
            ? `${totalActivities} AI-involved or classified ${totalActivities === 1 ? "activity" : "activities"} this ${noun}.`
            : `No AI-involved activities recorded this ${noun}. That is a perfectly good ${noun}.`}
        </p>
        <ul className="grid gap-3 md:grid-cols-2">
          {rows.map((row) => (
            <li key={row.key} className={cn("rounded-lg border bg-card p-4", row.activities === 0 && "opacity-70")}>
              <div className="mb-2 flex items-baseline justify-between gap-2">
                <h3 className="font-medium">{ACTIVITY_CLASSIFICATION_LABELS[row.key] ?? "Not said"}</h3>
                <span className="text-sm text-muted-foreground">
                  {row.activities} {row.activities === 1 ? "activity" : "activities"}
                </span>
              </div>
              <ShareBar
                value={(row.activities / maxActivities) * 100}
                tone={BAR_TONE[row.key]}
                label={`${ACTIVITY_CLASSIFICATION_LABELS[row.key]} activities relative to the largest group`}
              />
              <p className="mt-2 text-xs text-muted-foreground">{ACTIVITY_CLASSIFICATION_DESCRIPTIONS[row.key]}</p>
              {row.activities ? (
                <dl className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
                  <Measure
                    label="Your time"
                    note={[
                      row.humanMinutesUnknownCount && row.humanMinutes !== null ? `${row.humanMinutesUnknownCount} unknown` : null,
                      row.humanMinutesEstimatedCount ? `${row.humanMinutesEstimatedCount} estimated` : null,
                    ]
                      .filter(Boolean)
                      .join(", ") || undefined}
                  >
                    {known(row.humanMinutes, (value) => formatMinutes(value))}
                    {row.humanMinutesEstimatedCount ? <span title="Includes estimates"> ≈</span> : null}
                  </Measure>
                  <Measure label="AI runtime">{known(row.aiRuntimeMinutes, (value) => formatMinutes(value))}</Measure>
                  <Measure label="Agent runs">{known(row.agentRuns, (value) => numberFormat.format(value))}</Measure>
                  <Measure label="Tokens">
                    {row.tokens === null ? (
                      <span className="text-muted-foreground">Unknown</span>
                    ) : (
                      <span title={numberFormat.format(row.tokens)}>{compactFormat.format(row.tokens)}</span>
                    )}
                  </Measure>
                </dl>
              ) : null}
            </li>
          ))}
        </ul>
      </section>

      {usage.allocation ? (
        <section aria-labelledby="allocation">
          <h2 id="allocation" className="mb-1 font-mono text-lg font-semibold">
            How you like to spend it, and how it went
          </h2>
          <p className="mb-4 text-sm text-muted-foreground">
            {usage.allocation.note} {usage.allocation.excluded.enjoyment || usage.allocation.excluded.unclassified
              ? `Left out: ${usage.allocation.excluded.enjoyment} enjoyment and ${usage.allocation.excluded.unclassified} unclassified.`
              : ""}
          </p>
          <div className="overflow-x-auto rounded-lg border bg-card">
            <table className="w-full min-w-[32rem] text-sm">
              <caption className="sr-only">Described allocation compared with what was recorded</caption>
              <thead>
                <tr className="border-b text-left text-xs text-muted-foreground">
                  <th scope="col" className="p-3 font-medium">
                    Kind
                  </th>
                  <th scope="col" className="p-3 font-medium">
                    You described
                  </th>
                  <th scope="col" className="p-3 font-medium">
                    Share of activities
                  </th>
                  <th scope="col" className="p-3 font-medium">
                    Share of your time
                  </th>
                </tr>
              </thead>
              <tbody>
                {ALLOCATED.map((key) => {
                  // Null when that share has not been described (allocations are optional).
                  const described = usage.allocation!.described[key] as number | null;
                  const byCount = usage.allocation!.actual.byActivityCount?.[key];
                  const byMinutes = usage.allocation!.actual.byHumanMinutes?.[key];
                  return (
                    <tr key={key} className="border-b last:border-0">
                      <th scope="row" className="p-3 text-left font-medium">
                        {ACTIVITY_CLASSIFICATION_LABELS[key]}
                      </th>
                      <td className="p-3">
                        {described === null ? (
                          <span className="text-muted-foreground">Not described</span>
                        ) : (
                          <div className="flex items-center gap-2">
                            <span className="w-10 font-mono">{described}%</span>
                            <ShareBar value={described} tone="bg-muted-foreground/50" label={`Described ${ACTIVITY_CLASSIFICATION_LABELS[key]}`} />
                          </div>
                        )}
                      </td>
                      <td className="p-3">
                        {byCount === undefined ? (
                          <span className="text-muted-foreground">Nothing recorded</span>
                        ) : (
                          <div className="flex items-center gap-2">
                            <span className="w-10 font-mono">{byCount}%</span>
                            <ShareBar value={byCount} tone={BAR_TONE[key]} label={`${ACTIVITY_CLASSIFICATION_LABELS[key]} share of activities`} />
                          </div>
                        )}
                      </td>
                      <td className="p-3">
                        {byMinutes === undefined ? (
                          <span className="text-muted-foreground">Unknown</span>
                        ) : (
                          <div className="flex items-center gap-2">
                            <span className="w-10 font-mono">{byMinutes}%</span>
                            <ShareBar value={byMinutes} tone={BAR_TONE[key]} label={`${ACTIVITY_CLASSIFICATION_LABELS[key]} share of your time`} />
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          {usage.allocation.actual.byActivityCount && !usage.allocation.actual.byHumanMinutes ? (
            <p className="mt-2 text-xs text-muted-foreground">
              Share of your time appears only when every activity in these three kinds has a known duration.
            </p>
          ) : null}
        </section>
      ) : (
        <p className="text-sm text-muted-foreground">
          No split of AI-assisted effort is described, so there is nothing to compare it with. If you would like one, you can{" "}
          <Link href="/settings#life-settings" className="text-primary underline-offset-2 hover:underline">
            describe it in settings
          </Link>
          .
        </p>
      )}

      <section aria-labelledby="impact">
        <h2 id="impact" className="mb-1 font-mono text-lg font-semibold">
          What it led to
        </h2>
        <p className="mb-4 text-sm text-muted-foreground">
          {usage.outcomes.total
            ? `${usage.outcomes.total} AI-involved ${usage.outcomes.total === 1 ? "outcome" : "outcomes"}: ${usage.outcomes.confirmed} confirmed, ${usage.outcomes.reported} reported and waiting for you, ${usage.outcomes.planned} planned.`
            : `No AI-involved outcomes this ${noun}.`}
        </p>
        {usage.outcomes.impact.length ? (
          <ul className="grid gap-3 sm:grid-cols-2">
            {usage.outcomes.impact.map((group) => (
              <li key={`${group.kind}-${group.unit ?? ""}`} className="rounded-lg border bg-card p-4">
                <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                  <h3 className="font-medium">{impactKindLabel(group.kind)}</h3>
                  {group.estimated ? (
                    <Badge variant="outline" className="text-xs font-normal">
                      ≈ Includes estimates
                    </Badge>
                  ) : null}
                </div>
                <dl className="grid grid-cols-2 gap-3">
                  <Measure label="Actual">
                    {group.actual === null ? <span className="text-muted-foreground">None recorded</span> : `${numberFormat.format(group.actual)}${group.unit ? ` ${group.unit}` : ""}`}
                  </Measure>
                  <Measure label="Projected">
                    {group.projected === null ? (
                      <span className="text-muted-foreground">None</span>
                    ) : (
                      <span className="text-muted-foreground">
                        {numberFormat.format(group.projected)}
                        {group.unit ? ` ${group.unit}` : ""}
                      </span>
                    )}
                  </Measure>
                </dl>
                <p className="mt-2 text-xs text-muted-foreground">
                  From {group.outcomes} {group.outcomes === 1 ? "outcome" : "outcomes"}. Projected figures have not happened yet.
                </p>
              </li>
            ))}
          </ul>
        ) : null}
      </section>
    </div>
  );
}
