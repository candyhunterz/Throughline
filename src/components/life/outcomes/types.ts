import type { OutcomeView } from "@/lib/life/outcomes";
import type { serializeEvent } from "@/lib/life/records";
import type { TimelineItem } from "@/lib/life/insights";

/** What a server value looks like after crossing into a client component as JSON. */
export type Jsonify<T> = T extends Date
  ? string
  : T extends (infer U)[]
    ? Jsonify<U>[]
    : T extends object
      ? { [K in keyof T]: Jsonify<T[K]> }
      : T;

export type OutcomeItem = Jsonify<OutcomeView>;
export type EventItem = Omit<Jsonify<ReturnType<typeof serializeEvent>>, "mediaLinks"> & {
  mediaLinks: { label: string; url: string }[];
};
export type TimelineEntry = Jsonify<TimelineItem>;

export type ThreadOption = { id: string; title: string };
export type DomainOption = { id: string; name: string; color: string; icon: string | null };

/** Passes a server value through JSON so its shape matches the client types above. */
export function toJson<T>(value: T): Jsonify<T> {
  return JSON.parse(JSON.stringify(value)) as Jsonify<T>;
}

export function normalizeLinks(value: unknown): { label: string; url: string }[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((item) =>
    item && typeof item === "object" && typeof (item as { url?: unknown }).url === "string"
      ? [{ label: String((item as { label?: unknown }).label ?? (item as { url: string }).url), url: (item as { url: string }).url }]
      : [],
  );
}
