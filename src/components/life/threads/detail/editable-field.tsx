"use client";

import { useId, useState } from "react";
import { Pencil, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { SafeMarkdown } from "@/components/life/safe-markdown";
import { cn } from "@/lib/utils";
import { useThreadEditor } from "./thread-editor";

/**
 * Shows a thread field and lets the person edit it in place. Empty fields invite an
 * entry without implying anything is missing.
 */
export function EditableField({
  field,
  label,
  value,
  multiline = false,
  markdown = false,
  required = false,
  placeholder,
  maxLength,
  rows = 3,
  hint,
  emptyLabel,
  headingLevel = "h2",
  hideLabel = false,
  displayClassName,
}: {
  field: string;
  label: string;
  value: string | null;
  multiline?: boolean;
  markdown?: boolean;
  required?: boolean;
  placeholder?: string;
  maxLength?: number;
  rows?: number;
  hint?: string;
  emptyLabel?: string;
  headingLevel?: "h2" | "h3";
  hideLabel?: boolean;
  displayClassName?: string;
}) {
  const id = useId();
  const { save, pending } = useThreadEditor();
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(value ?? "");
  const Heading = headingLevel;

  function start() {
    setDraft(value ?? "");
    setEditing(true);
  }

  function commit() {
    const next = draft.trim();
    if (required && !next) return;
    if (next === (value ?? "").trim()) {
      setEditing(false);
      return;
    }
    save({ [field]: next ? draft : null }, { onSuccess: () => setEditing(false) });
  }

  function onKeyDown(event: React.KeyboardEvent) {
    if (event.key === "Escape") {
      event.preventDefault();
      setEditing(false);
    } else if (event.key === "Enter" && (!multiline || event.metaKey || event.ctrlKey)) {
      event.preventDefault();
      commit();
    }
  }

  if (editing) {
    return (
      <div className="space-y-2">
        <label htmlFor={id} className={cn("text-sm font-medium", hideLabel && "sr-only")}>
          {label}
        </label>
        {multiline ? (
          <Textarea
            id={id}
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            onKeyDown={onKeyDown}
            placeholder={placeholder}
            maxLength={maxLength}
            rows={rows}
            autoFocus
            aria-describedby={`${id}-hint`}
          />
        ) : (
          <Input
            id={id}
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            onKeyDown={onKeyDown}
            placeholder={placeholder}
            maxLength={maxLength}
            autoFocus
            aria-describedby={`${id}-hint`}
          />
        )}
        <p id={`${id}-hint`} className="text-xs text-muted-foreground">
          {hint ? `${hint} ` : ""}
          {multiline ? "Ctrl+Enter to save, Esc to cancel." : "Enter to save, Esc to cancel."}
        </p>
        <div className="flex gap-2">
          <Button size="sm" onClick={commit} disabled={pending || (required && !draft.trim())}>
            {pending ? "Saving…" : "Save"}
          </Button>
          <Button size="sm" variant="ghost" onClick={() => setEditing(false)} disabled={pending}>
            Cancel
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="group space-y-1">
      <div className="flex items-center justify-between gap-2">
        <Heading className={cn("text-sm font-medium text-muted-foreground", hideLabel && "sr-only")}>{label}</Heading>
        {value ? (
          <Button
            variant="ghost"
            size="sm"
            className="h-7 px-2 text-muted-foreground opacity-70 group-hover:opacity-100 focus-visible:opacity-100"
            onClick={start}
            aria-label={`Edit ${label.toLowerCase()}`}
          >
            <Pencil className="h-3.5 w-3.5" aria-hidden />
          </Button>
        ) : null}
      </div>
      {value ? (
        markdown ? (
          <SafeMarkdown className={displayClassName}>{value}</SafeMarkdown>
        ) : (
          <p className={cn("whitespace-pre-wrap break-words text-sm leading-relaxed", displayClassName)}>{value}</p>
        )
      ) : (
        <button
          type="button"
          onClick={start}
          className="flex w-full items-center gap-1.5 rounded-md border border-dashed px-3 py-2 text-left text-sm text-muted-foreground outline-none transition-colors hover:border-primary/50 hover:text-foreground focus-visible:ring-[3px] focus-visible:ring-ring/50"
        >
          <Plus className="h-3.5 w-3.5" aria-hidden />
          {emptyLabel ?? `Add ${label.toLowerCase()}`}
        </button>
      )}
    </div>
  );
}
