import { lifeRoute, enumParam, writeResponse } from "@/lib/life/http";
import { idempotencyKeyFromHeaders, optionalDateParam, parseJsonBody, parsePageParams } from "@/lib/api/validation";
import { REVIEW_PERIODS } from "@/lib/life/constants";
import { getUserTimeZone } from "@/lib/life/common";
import { createReview, listReviews } from "@/lib/life/records";
import { parseAnchor, periodBounds } from "@/lib/life/time";
import { reviewCreateSchema } from "@/lib/life/validation";

export const GET = lifeRoute("life:read", ({ actor, searchParams }) =>
  listReviews(
    actor,
    {
      period: enumParam(searchParams, "period", REVIEW_PERIODS),
      from: optionalDateParam(searchParams.get("from"), "from"),
      to: optionalDateParam(searchParams.get("to"), "to"),
    },
    parsePageParams(searchParams),
  ),
);

/** Saves a review the person or an agent wrote. periodEnd defaults to the end of the period, in the person's time zone. */
export const POST = lifeRoute("life:reviews", async ({ actor, request }) => {
  const copy = request.clone();
  const input = await parseJsonBody(request, reviewCreateSchema, { maxBytes: 512 * 1024 });
  const timeZone = await getUserTimeZone(actor.userId);
  // A date-only periodStart ("2026-12-07") names a calendar day in the person's
  // time zone, not midnight UTC, so it is snapped to the start of that local period.
  const raw = (await copy.json().catch(() => null)) as { periodStart?: unknown } | null;
  const dateOnly = typeof raw?.periodStart === "string" && /^\d{4}-\d{2}-\d{2}$/.test(raw.periodStart.trim());
  const bounds = periodBounds(
    input.period,
    dateOnly ? parseAnchor((raw!.periodStart as string).trim(), timeZone) : input.periodStart,
    timeZone,
  );
  const periodStart = dateOnly ? bounds.start : input.periodStart;
  const periodEnd = input.periodEnd ?? bounds.end;
  return writeResponse(
    await createReview(actor, { ...input, periodStart, periodEnd }, idempotencyKeyFromHeaders(request)),
  );
});
