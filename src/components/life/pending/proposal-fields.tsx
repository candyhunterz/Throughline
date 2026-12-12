import { formatLifeDate } from "@/components/life/format";
import { fieldLabel, valueLabel } from "@/components/life/threads/labels";

export type PatchContext = {
  timeZone: string;
  domainNames: Map<string, string>;
  threadTitles: Map<string, string>;
  curriculumNames: Map<number, string>;
};

const DATE_FIELDS = new Set(["targetDate", "occurredAt", "occurredEndAt", "startDate", "endDate", "observedAt", "periodStart", "periodEnd"]);
/** Dates whose display follows the record's date precision (month, year, approximate). */
const PRECISE_FIELDS = new Set(["occurredAt", "occurredEndAt", "startDate", "endDate"]);
/** Fields that steer the proposal rather than change the record. */
const META_FIELDS = new Set(["expectedVersion", "propose", "reason", "changeNote"]);

function formatValue(field: string, value: unknown, context: PatchContext, precision = "day", emptyLabel = "Cleared"): string {
  if (value instanceof Date) value = value.toISOString();
  if (value === null || value === undefined || value === "") return emptyLabel;
  if (typeof value === "boolean") return value ? "Yes" : "No";
  if (typeof value === "number") {
    if (field === "curriculumId") return context.curriculumNames.get(value) ?? "A curriculum";
    return String(value);
  }
  if (typeof value === "string") {
    if (DATE_FIELDS.has(field)) {
      const formatted = formatLifeDate(value, context.timeZone, PRECISE_FIELDS.has(field) ? precision : "day");
      if (formatted) return formatted;
    }
    return valueLabel(field, value);
  }
  if (Array.isArray(value)) {
    if (value.length === 0) return "None";
    if (field === "domainIds") return value.map((id) => context.domainNames.get(String(id)) ?? "A removed domain").join(", ");
    if (field === "threadIds") return value.map((id) => context.threadTitles.get(String(id)) ?? "A thread").join(", ");
    return value
      .map((item) => {
        if (item && typeof item === "object" && "label" in item && "url" in item) {
          return `${String((item as { label: unknown }).label)} (${String((item as { url: unknown }).url)})`;
        }
        return typeof item === "string" ? item : JSON.stringify(item);
      })
      .join(", ");
  }
  return JSON.stringify(value);
}

/**
 * The fields an agent proposes to change, each beside its current value. Agent text is
 * never rendered as HTML or links. `current` is null when the record no longer exists,
 * and undefined when the current values could not be looked up.
 */
export function ProposalFields({
  patch,
  context,
  current,
}: {
  patch: unknown;
  context: PatchContext;
  current?: Record<string, unknown> | null;
}) {
  const raw = patch && typeof patch === "object" && !Array.isArray(patch) ? (patch as Record<string, unknown>) : {};
  const entries = Object.entries(raw).filter(([field]) => !META_FIELDS.has(field));
  if (!entries.length) return <p className="text-sm text-muted-foreground">No fields in this proposal.</p>;
  const proposedPrecision = typeof raw.datePrecision === "string" ? raw.datePrecision : undefined;
  const currentPrecision = typeof current?.datePrecision === "string" ? current.datePrecision : "day";
  const showCurrent = current !== undefined;
  return (
    <dl className="divide-y rounded-md border text-sm">
      {showCurrent ? (
        <div className="hidden gap-3 p-2.5 text-xs font-medium text-muted-foreground sm:grid sm:grid-cols-[10rem_1fr_1fr]" aria-hidden>
          <span>Field</span>
          <span>Now</span>
          <span>Proposed</span>
        </div>
      ) : null}
      {entries.map(([field, value]) => (
        <div key={field} className={showCurrent ? "grid gap-1 p-2.5 sm:grid-cols-[10rem_1fr_1fr] sm:gap-3" : "grid gap-1 p-2.5 sm:grid-cols-[10rem_1fr] sm:gap-3"}>
          <dt className="text-muted-foreground">{fieldLabel(field)}</dt>
          {showCurrent ? (
            <dd className="whitespace-pre-wrap break-words text-muted-foreground">
              <span className="font-medium sm:sr-only">Now: </span>
              {current === null
                ? "Record no longer exists"
                : field in current
                  ? formatValue(field, current[field], context, currentPrecision, "Not set")
                  : "Not shown"}
            </dd>
          ) : null}
          <dd className="whitespace-pre-wrap break-words">
            {showCurrent ? <span className="font-medium text-muted-foreground sm:sr-only">Proposed: </span> : null}
            {formatValue(field, value, context, proposedPrecision ?? currentPrecision)}
          </dd>
        </div>
      ))}
    </dl>
  );
}
