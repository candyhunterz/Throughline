/**
 * Turns the "related" data the annual summary attaches to each prompt into a few short
 * memory joggers. They are reminders of what was recorded, never suggested answers.
 */
import { formatMinutes } from "@/components/life/format";

const MAX = 8;

function shorten(text: string, length = 90) {
  const flat = text.replace(/\s+/g, " ").trim();
  return flat.length > length ? `${flat.slice(0, length - 1)}…` : flat;
}

function collect(value: unknown, out: string[]) {
  if (out.length >= MAX || value === null || value === undefined) return;
  if (Array.isArray(value)) {
    for (const item of value) collect(item, out);
    return;
  }
  if (typeof value !== "object") return;
  const record = value as Record<string, unknown>;
  if (typeof record.minutesLogged === "number") {
    if (record.minutesLogged > 0) out.push(`${formatMinutes(record.minutesLogged)} of learning logged`);
    if (typeof record.topicsCompleted === "number" && record.topicsCompleted > 0) {
      out.push(`${record.topicsCompleted} learning ${record.topicsCompleted === 1 ? "topic" : "topics"} completed`);
    }
    return;
  }
  if (typeof record.title === "string") {
    out.push(shorten(record.title));
    return;
  }
  if (typeof record.body === "string") {
    out.push(`“${shorten(record.body)}”`);
    return;
  }
  for (const nested of Object.values(record)) collect(nested, out);
}

export function joggersFor(related: unknown): string[] {
  const out: string[] = [];
  collect(related, out);
  return [...new Set(out)].slice(0, MAX);
}
