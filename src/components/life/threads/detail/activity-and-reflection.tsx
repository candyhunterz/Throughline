"use client";

import { useEffect, useId, useRef, useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import { createActivityAction, createReflectionAction, deleteActivityAction, deleteReflectionAction } from "@/actions/life";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { fromDateInputValue, toDateInputValue } from "@/components/life/format";
import {
  ACTIVITY_CLASSIFICATIONS,
  ACTIVITY_CLASSIFICATION_DESCRIPTIONS,
  ACTIVITY_CLASSIFICATION_LABELS,
  INVOLVEMENT_LEVELS,
  INVOLVEMENT_LABELS,
  REFLECTION_KINDS,
  REFLECTION_KIND_LABELS,
  type ActivityClassification,
  type Visibility,
} from "@/lib/life/constants";
import { clearDraft, readDraft, useDiscardGuard, useDraftAutosave } from "@/components/life/writing-guard";
import { ConfirmDialog } from "../confirm-dialog";
import { VISIBILITY_HELP } from "../labels";
import { useLifeAction } from "../use-life-action";

function dayToInstant(value: string, timeZone: string) {
  return value === toDateInputValue(new Date(), timeZone) ? new Date().toISOString() : fromDateInputValue(value, timeZone);
}

export function LogActivityDialog({
  threadId,
  timeZone,
  visibility,
  aiUsageEnabled,
}: {
  threadId: string;
  timeZone: string;
  visibility: Visibility;
  aiUsageEnabled: boolean;
}) {
  const formId = useId();
  const { pending, run } = useLifeAction();
  const [open, setOpen] = useState(false);
  const blank = {
    summary: "",
    date: toDateInputValue(new Date(), timeZone),
    minutes: "",
    estimate: false,
    classification: "unclassified" as ActivityClassification,
    aiInvolvement: "none",
  };
  const [draft, setDraft] = useState(blank);
  const set = (patch: Partial<typeof blank>) => setDraft((value) => ({ ...value, ...patch }));
  const field = (name: string) => `${formId}-${name}`;
  const minutes = draft.minutes.trim() ? Number(draft.minutes) : null;
  const minutesInvalid = minutes !== null && (!Number.isInteger(minutes) || minutes < 0 || minutes > 100_000);

  function submit(event: React.FormEvent) {
    event.preventDefault();
    const occurredAt = draft.date ? dayToInstant(draft.date, timeZone) : null;
    if (!draft.summary.trim() || !occurredAt || minutesInvalid) return;
    run(
      () =>
        createActivityAction({
          summary: draft.summary.trim(),
          occurredAt,
          humanMinutes: minutes,
          humanMinutesEstimate: minutes !== null && draft.estimate,
          aiInvolvement: draft.aiInvolvement,
          ...(aiUsageEnabled ? { classification: draft.classification } : {}),
          visibility,
          threadIds: [threadId],
        }),
      { success: "Activity logged", onSuccess: () => setOpen(false) },
    );
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (next) setDraft(blank);
      }}
    >
      <DialogTrigger asChild>
        <Button variant="outline" size="sm">
          <Plus className="mr-1.5 h-4 w-4" aria-hidden />
          Log activity
        </Button>
      </DialogTrigger>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="font-mono">Log activity</DialogTitle>
          <DialogDescription>Something you spent time on. It does not need to have produced anything.</DialogDescription>
        </DialogHeader>
        <form id={formId} onSubmit={submit} className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor={field("summary")}>What you did</Label>
            <Input
              id={field("summary")}
              value={draft.summary}
              onChange={(event) => set({ summary: event.target.value })}
              placeholder="e.g. Fed the starter and tried a new shaping method"
              maxLength={300}
              required
              autoFocus
            />
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor={field("date")}>Date</Label>
              <Input id={field("date")} type="date" value={draft.date} onChange={(event) => set({ date: event.target.value })} required />
            </div>
            <div className="space-y-2">
              <Label htmlFor={field("minutes")}>Your time, in minutes</Label>
              <Input
                id={field("minutes")}
                inputMode="numeric"
                value={draft.minutes}
                onChange={(event) => set({ minutes: event.target.value })}
                placeholder="Leave blank if unknown"
                aria-invalid={minutesInvalid}
                aria-describedby={field("minutes-help")}
              />
              <p id={field("minutes-help")} className="text-xs text-muted-foreground">
                {minutesInvalid ? "Use a whole number of minutes." : "Optional."}
              </p>
            </div>
          </div>
          {minutes !== null ? (
            <div className="flex items-center justify-between gap-3">
              <Label htmlFor={field("estimate")}>The time is an estimate</Label>
              <Switch id={field("estimate")} checked={draft.estimate} onCheckedChange={(estimate) => set({ estimate })} />
            </div>
          ) : null}
          <div className="space-y-2">
            <Label htmlFor={field("ai")}>How involved was AI</Label>
            <Select value={draft.aiInvolvement} onValueChange={(aiInvolvement) => set({ aiInvolvement })}>
              <SelectTrigger id={field("ai")} className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {INVOLVEMENT_LEVELS.map((level) => (
                  <SelectItem key={level} value={level}>
                    {INVOLVEMENT_LABELS[level]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          {aiUsageEnabled ? (
            <div className="space-y-2">
              <Label htmlFor={field("classification")}>Kind of effort</Label>
              <Select value={draft.classification} onValueChange={(value) => set({ classification: value as ActivityClassification })}>
                <SelectTrigger id={field("classification")} className="w-full" aria-describedby={field("classification-help")}>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {ACTIVITY_CLASSIFICATIONS.map((value) => (
                    <SelectItem key={value} value={value}>
                      {ACTIVITY_CLASSIFICATION_LABELS[value]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <p id={field("classification-help")} className="text-xs text-muted-foreground">
                {ACTIVITY_CLASSIFICATION_DESCRIPTIONS[draft.classification]}
              </p>
            </div>
          ) : null}
          {visibility !== "standard" ? (
            <p className="text-xs text-muted-foreground">
              Saved as {VISIBILITY_HELP[visibility].label.toLowerCase()}, like this thread.
            </p>
          ) : null}
        </form>
        <DialogFooter>
          <Button variant="outline" type="button" onClick={() => setOpen(false)} disabled={pending}>
            Cancel
          </Button>
          <Button type="submit" form={formId} disabled={pending || !draft.summary.trim() || !draft.date || minutesInvalid}>
            {pending ? "Saving…" : "Log it"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

type ReflectionDraft = { kind: string; body: string; important: boolean };

export function ReflectionForm({ threadId, visibility }: { threadId: string; visibility: Visibility }) {
  const formId = useId();
  const draftKey = `reflection:${threadId}`;
  const { pending, run } = useLifeAction();
  const [open, setOpen] = useState(false);
  const [kind, setKind] = useState<string>("observation");
  const [body, setBody] = useState("");
  const [important, setImportant] = useState(false);
  const openButton = useRef<HTMLButtonElement>(null);
  const focusOpenButton = useRef(false);
  const guard = useDiscardGuard(body.trim().length > 0, () => clearDraft(draftKey));
  useDraftAutosave(open ? draftKey : null, { kind, body, important } satisfies ReflectionDraft, !body.trim());

  // Hand focus back to "Write a reflection" once the form closes.
  useEffect(() => {
    if (!open && focusOpenButton.current) {
      focusOpenButton.current = false;
      openButton.current?.focus();
    }
  }, [open]);

  function reset() {
    setBody("");
    setImportant(false);
    setKind("observation");
  }

  function startWriting() {
    const draft = readDraft<ReflectionDraft>(draftKey);
    if (draft && typeof draft.body === "string") {
      setBody(draft.body);
      setKind(REFLECTION_KINDS.includes(draft.kind as (typeof REFLECTION_KINDS)[number]) ? draft.kind : "observation");
      setImportant(Boolean(draft.important));
    }
    setOpen(true);
  }

  function close() {
    guard.requestClose(() => {
      reset();
      focusOpenButton.current = true;
      setOpen(false);
    });
  }

  function submit(event: React.FormEvent) {
    event.preventDefault();
    if (!body.trim()) return;
    run(() => createReflectionAction({ body, kind, important, threadId, visibility }), {
      success: "Reflection saved",
      onSuccess: () => {
        clearDraft(draftKey);
        reset();
        focusOpenButton.current = true;
        setOpen(false);
      },
    });
  }

  if (!open) {
    return (
      <Button ref={openButton} variant="outline" size="sm" onClick={startWriting}>
        <Plus className="mr-1.5 h-4 w-4" aria-hidden />
        Write a reflection
      </Button>
    );
  }

  return (
    <form onSubmit={submit} className="w-full space-y-3 rounded-lg border bg-card p-4" aria-label="Write a reflection">
      {guard.dialog}
      <div className="space-y-2">
        <Label htmlFor={`${formId}-kind`}>Kind of reflection</Label>
        <Select value={kind} onValueChange={setKind}>
          <SelectTrigger id={`${formId}-kind`} className="w-full sm:w-64">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {REFLECTION_KINDS.map((value) => (
              <SelectItem key={value} value={value}>
                {REFLECTION_KIND_LABELS[value]}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      <div className="space-y-2">
        <Label htmlFor={`${formId}-body`}>Your words</Label>
        <Textarea
          id={`${formId}-body`}
          value={body}
          onChange={(event) => setBody(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Escape") {
              event.preventDefault();
              close();
            }
            if (event.key === "Enter" && (event.metaKey || event.ctrlKey)) submit(event);
          }}
          placeholder="e.g. I enjoy this most when nobody is watching the clock."
          rows={4}
          maxLength={20_000}
          autoFocus
          aria-describedby={`${formId}-hint`}
        />
        <p id={`${formId}-hint`} className="text-xs text-muted-foreground">
          Markdown works here. Ctrl+Enter to save. A draft is kept in this browser until you save.
          {visibility !== "standard" ? ` Saved as ${VISIBILITY_HELP[visibility].label.toLowerCase()}, like this thread.` : ""}
        </p>
      </div>
      <div className="flex items-center gap-2">
        <Switch id={`${formId}-important`} checked={important} onCheckedChange={setImportant} />
        <Label htmlFor={`${formId}-important`} className="font-normal">
          Keep this in mind for my yearly review
        </Label>
      </div>
      <div className="flex gap-2">
        <Button type="submit" size="sm" disabled={pending || !body.trim()}>
          {pending ? "Saving…" : "Save reflection"}
        </Button>
        <Button type="button" size="sm" variant="ghost" onClick={close} disabled={pending}>
          Cancel
        </Button>
      </div>
    </form>
  );
}

export function DeleteRecordButton({
  kind,
  id,
  label,
}: {
  kind: "activity" | "reflection";
  id: string;
  label: string;
}) {
  const { pending, run } = useLifeAction();
  const noun = kind === "activity" ? "activity" : "reflection";
  return (
    <ConfirmDialog
      title={`Delete this ${noun}?`}
      description={`“${label.length > 80 ? `${label.slice(0, 80)}…` : label}” will be removed for good.`}
      confirmLabel="Delete"
      pending={pending}
      onConfirm={(close) =>
        run(() => (kind === "activity" ? deleteActivityAction(id) : deleteReflectionAction(id)), {
          success: "Deleted",
          onSuccess: close,
        })
      }
      trigger={
        <Button variant="ghost" size="icon" className="h-7 w-7 shrink-0 text-muted-foreground hover:text-destructive" aria-label={`Delete ${noun}`}>
          <Trash2 className="h-3.5 w-3.5" />
        </Button>
      }
    />
  );
}
