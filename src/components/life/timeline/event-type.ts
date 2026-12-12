import { EVENT_TYPE_LABELS, type EventType } from "@/lib/life/constants";

export function eventTypeLabel(type: string | null | undefined) {
  if (!type) return "";
  return EVENT_TYPE_LABELS[type as EventType] ?? type;
}
