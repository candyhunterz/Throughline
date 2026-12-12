import { fieldLabel } from "@/components/life/threads/labels";

const GENERIC = "Something in this form needs another look.";

/** Validation messages that say nothing a person can act on. */
const BARE = /^(invalid (input|id|request body|json body)|required|expected .+)$/i;

/**
 * Server actions report validation problems as "path: message" (for example
 * "domainIds.0: Invalid id"). This turns those into a plain sentence that names the field
 * in everyday words, and leaves already-plain messages as they are.
 */
export function friendlyError(message: string | null | undefined): string {
  const text = (message ?? "").trim();
  if (!text) return "Something went wrong. Please try again.";
  const match = /^([A-Za-z][A-Za-z0-9_]*)(?:\.[A-Za-z0-9_]+)*: (.+)$/.exec(text);
  if (match) {
    const field = match[1];
    if (field === "Input") return GENERIC;
    const label = fieldLabel(field);
    return `Something in this form needs another look: ${label.charAt(0).toLowerCase()}${label.slice(1)}.`;
  }
  if (BARE.test(text)) return GENERIC;
  return text;
}
