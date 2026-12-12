/** Plain helpers shared by the server thread page and its client controls. */
export type ThreadLink = { label: string; url: string };

export function parseLinks(value: unknown): ThreadLink[] {
  if (!Array.isArray(value)) return [];
  return value.filter(
    (item): item is ThreadLink =>
      typeof item === "object" && item !== null && typeof item.label === "string" && typeof item.url === "string",
  );
}
