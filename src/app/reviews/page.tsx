import type { Metadata } from "next";
import Link from "next/link";
import { NotebookPen } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { getLifeSession } from "@/components/life/session";
import { EmptyState, PageHeader } from "@/components/life/page-header";
import { getPeriodSummary } from "@/lib/life/insights";
import { listActivities, listReviews } from "@/lib/life/records";
import { resolvePeriod } from "@/components/life/reviews/period";
import { PeriodNav } from "@/components/life/reviews/period-nav";
import { SummaryView } from "@/components/life/reviews/summary-view";
import { ReviewComposer, type ReviewPrompt } from "@/components/life/reviews/review-composer";
import { SavedReviews, type SavedReview } from "@/components/life/reviews/saved-reviews";
import { joggersFor } from "@/components/life/reviews/joggers";
import { toJson } from "@/components/life/outcomes/types";

export const metadata: Metadata = { title: "Reviews · Throughline" };

function normalizeAnswers(value: unknown): Record<string, string> {
  if (!value || typeof value !== "object" || Array.isArray(value)) return {};
  return Object.fromEntries(
    Object.entries(value as Record<string, unknown>).filter((entry): entry is [string, string] => typeof entry[1] === "string"),
  );
}

export default async function ReviewsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { actor, timeZone, settings } = await getLifeSession();

  if (!settings.reviewsEnabled) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-8">
        <PageHeader title="Reviews" />
        <EmptyState
          icon={<NotebookPen className="h-6 w-6" aria-hidden />}
          title="Reviews are turned off"
          description="Weekly, monthly and annual reviews are an optional way to look back. You can turn them on whenever you like."
          action={
            <Link href="/settings#life-settings" className={buttonVariants({ variant: "outline" })}>
              Open settings
            </Link>
          }
        />
      </div>
    );
  }

  const resolved = resolvePeriod(await searchParams, timeZone);
  const [summary, activities, reviewPage] = await Promise.all([
    getPeriodSummary(actor, resolved.period, resolved.anchor),
    listActivities(actor, { from: resolved.start, to: resolved.end }, { limit: 25 }),
    listReviews(actor, { period: resolved.period }, { limit: 100 }),
  ]);

  // listReviews has no date filter, so keep the ones that start inside this period.
  const reviews: SavedReview[] = toJson(
    reviewPage.items.filter((review) => review.periodStart >= resolved.start && review.periodStart < resolved.end),
  ).map((review) => ({ ...review, answers: normalizeAnswers(review.answers) }));

  const prompts: ReviewPrompt[] =
    "prompts" in summary
      ? summary.prompts.map((prompt) => ({ key: prompt.key, label: prompt.label, joggers: joggersFor(prompt.related) }))
      : [];

  const periodStart = resolved.start.toISOString();
  const periodEnd = resolved.end.toISOString();

  return (
    <div className="mx-auto max-w-5xl px-4 py-8">
      <PageHeader
        title="Reviews"
        description="A look back at what happened, in your own time. Nothing here is a score, and a quiet stretch needs no explanation."
      />

      <PeriodNav basePath="/reviews" resolved={resolved} />

      <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,24rem)]">
        <section aria-labelledby="summary-heading" className="min-w-0">
          <h2 id="summary-heading" className="mb-4 font-mono text-lg font-semibold">
            What was recorded
          </h2>
          <SummaryView
            summary={summary}
            activities={activities.items}
            activitiesHasMore={Boolean(activities.nextCursor)}
            timeZone={timeZone}
            noun={resolved.noun}
          />
        </section>

        <div className="min-w-0 space-y-8">
          <section aria-labelledby="write-heading" className="rounded-lg border bg-card p-4">
            <h2 id="write-heading" className="mb-1 font-mono text-lg font-semibold">
              {resolved.period === "annual" ? "Your year in your words" : "Write a review"}
            </h2>
            <p className="mb-4 text-sm text-muted-foreground">
              {resolved.isFuture
                ? `This ${resolved.noun} hasn't happened yet, but you can write ahead if you like.`
                : resolved.period === "annual"
                  ? "Eight questions, all optional. The notes under each are only reminders of what you recorded."
                  : `Only if you feel like it. For ${resolved.label}.`}
            </p>
            <ReviewComposer
              key={`${resolved.period}-${periodStart}`}
              period={resolved.period}
              periodStart={periodStart}
              periodEnd={periodEnd}
              periodLabel={resolved.label}
              prompts={prompts}
            />
          </section>

          <section aria-labelledby="saved-heading">
            <h2 id="saved-heading" className="mb-3 font-mono text-lg font-semibold">
              Saved for this {resolved.noun}
            </h2>
            <SavedReviews
              reviews={reviews}
              period={resolved.period}
              periodStart={periodStart}
              periodEnd={periodEnd}
              periodLabel={resolved.label}
              prompts={prompts}
              timeZone={timeZone}
            />
          </section>
        </div>
      </div>
    </div>
  );
}
