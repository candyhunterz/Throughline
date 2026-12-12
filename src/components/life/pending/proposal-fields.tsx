import { formatLifeDate } from "@/components/life/format";
import { fieldLabel, valueLabel } from "@/components/life/threads/labels";

export type PatchContext = {
  timeZone: string;
  domainNames: Map<string, string>;
  threadTitles: Map<string, string>;
  curriculumNames: Map<number, string>;
};

const DATE_FIELDS = new Set(["targetDate", "occurredAt", "occurredEndAt", "startDate", "endDate", "observedAt", "periodStart", "periodEnd"]);

function formatValue(field: string, value: unknown, context: PatchContext): string {
  if (value === null || value === undefined || value === "") return "Cleared";
  if (typeof value === "boolean") return value ? "Yes" : "No";
  if (typeof value === "number") {
    if (field === "curriculumId") return context.curriculumNames.get(value) ?? "A curriculum";
    return String(value);
  }
  if (typeof value === "string") {
    if (DATE_FIELDS.has(field)) {
      const formatted = formatLifeDate(value, context.timeZone);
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

/** The fields and values an agent proposes, as plain text. Agent text is never rendered as HTML or links. */
export function ProposalFields({ patch, context }: { patch: unknown; context: PatchContext }) {
  const entries = patch && typeof patch === "object" && !Array.isArray(patch) ? Object.entries(patch as Record<string, unknown>) : [];
  if (!entries.length) return <p className="text-sm text-muted-foreground">No fields in this proposal.</p>;
  return (
    <dl className="divide-y rounded-md border text-sm">
      {entries.map(([field, value]) => (
        <div key={field} className="grid gap-1 p-2.5 sm:grid-cols-[10rem_1fr] sm:gap-3">
          <dt className="text-muted-foreground">{fieldLabel(field)}</dt>
          <dd className="whitespace-pre-wrap break-words">{formatValue(field, value, context)}</dd>
        </div>
      ))}
    </dl>
  );
}
