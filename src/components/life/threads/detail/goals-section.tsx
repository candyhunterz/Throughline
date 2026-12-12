"use client";

import { useId, useState } from "react";
import { Flag, MoreHorizontal, NotebookPen, Pencil, Plus, Trash2 } from "lucide-react";
import {
  addGoalObservationAction,
  createGoalAction,
  deleteGoalAction,
  updateGoalAction,
} from "@/actions/life";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Progress } from "@/components/ui/progress";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { SourceBadge } from "@/components/life/badges";
import { formatLifeDate, fromDateInputValue, toDateInputValue } from "@/components/life/format";
import { GOAL_STATUSES, GOAL_STATUS_LABELS, type GoalStatus } from "@/lib/life/constants";
import type { getThreadDetail } from "@/lib/life/threads";
import { cn } from "@/lib/utils";
import { ConfirmDialog } from "../confirm-dialog";
import { useLifeAction } from "../use-life-action";

export type GoalView = Awaited<ReturnType<typeof getThreadDetail>>["goals"][number];

const STATUS_HELP: Record<GoalStatus, string> = {
  open: "Still in play.",
  achieved: "It happened.",
  revised: "You changed what this goal means. That is part of the work.",
  paused: "Set down for now.",
  let_go: "No longer something you want. Letting go is a real outcome, not a failure.",
};

function parseNumber(value: string): number | null | "invalid" {
  const trimmed = value.trim();
  if (!trimmed) return null;
  const number = Number(trimmed);
  return Number.isFinite(number) ? number : "invalid";
}

function formatNumber(value: number | null, unit: string | null) {
  if (value === null) return "";
  const text = Number.isInteger(value) ? String(value) : value.toFixed(2).replace(/\.?0+$/, "");
  return unit ? `${text} ${unit}` : text;
}

function todayInput(timeZone: string) {
  return toDateInputValue(new Date(), timeZone);
}

/** A day picked in the person's time zone; today means now, so the latest entry sorts last. */
function dayToInstant(value: string, timeZone: string) {
  if (!value) return null;
  return value === todayInput(timeZone) ? new Date().toISOString() : fromDateInputValue(value, timeZone);
}

function GoalDialog({
  threadId,
  timeZone,
  goal,
  trigger,
}: {
  threadId: string;
  timeZone: string;
  goal?: GoalView;
  trigger: React.ReactNode;
}) {
  const formId = useId();
  const { pending, run } = useLifeAction();
  const [open, setOpen] = useState(false);
  const blank = {
    kind: goal?.kind ?? "goal",
    title: goal?.title ?? "",
    successDescription: goal?.successDescription ?? "",
    measurable: goal?.measurable ?? false,
    targetValue: goal?.targetValue?.toString() ?? "",
    baselineValue: goal?.baselineValue?.toString() ?? "",
    currentValue: goal?.currentValue?.toString() ?? "",
    unit: goal?.unit ?? "",
    targetDate: toDateInputValue(goal?.targetDate, timeZone),
  };
  const [draft, setDraft] = useState(blank);
  const set = (patch: Partial<typeof blank>) => setDraft((value) => ({ ...value, ...patch }));
  const field = (name: string) => `${formId}-${name}`;

  function submit(event: React.FormEvent) {
    event.preventDefault();
    if (!draft.title.trim()) return;
    const target = draft.measurable ? parseNumber(draft.targetValue) : null;
    const baseline = draft.measurable ? parseNumber(draft.baselineValue) : null;
    const current = draft.measurable ? parseNumber(draft.currentValue) : null;
    if (target === "invalid" || baseline === "invalid" || current === "invalid") return;
    if (draft.measurable && target === null) return;
    const input = {
      kind: draft.kind,
      title: draft.title.trim(),
      successDescription: draft.successDescription.trim() || null,
      targetValue: target,
      baselineValue: baseline,
      unit: draft.measurable ? draft.unit.trim() || null : null,
      targetDate: draft.targetDate ? fromDateInputValue(draft.targetDate, timeZone) : null,
      ...(goal ? (draft.measurable ? {} : { currentValue: null }) : { currentValue: current }),
    };
    run(
      () => (goal ? updateGoalAction(goal.id, threadId, { ...input, expectedVersion: goal.version }) : createGoalAction(threadId, input)),
      { success: goal ? "Saved" : input.kind === "milestone" ? "Milestone added" : "Goal added", onSuccess: () => setOpen(false) },
    );
  }

  const invalidNumber =
    draft.measurable &&
    [draft.targetValue, draft.baselineValue, draft.currentValue].some((value) => parseNumber(value) === "invalid");

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (next) setDraft(blank);
      }}
    >
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="font-mono">{goal ? "Edit" : "Add a goal or milestone"}</DialogTitle>
          <DialogDescription>Optional, and always revisable. A goal can be a feeling as much as a number.</DialogDescription>
        </DialogHeader>
        <form id={formId} onSubmit={submit} className="space-y-4">
          <fieldset className="space-y-2">
            <legend className="text-sm font-medium">Kind</legend>
            <div className="flex gap-2">
              {(["goal", "milestone"] as const).map((kind) => (
                <button
                  key={kind}
                  type="button"
                  aria-pressed={draft.kind === kind}
                  onClick={() => set({ kind })}
                  className={cn(
                    "rounded-full border px-3 py-1 text-sm outline-none transition-colors focus-visible:ring-[3px] focus-visible:ring-ring/50",
                    draft.kind === kind ? "border-primary bg-primary/10" : "border-border text-muted-foreground hover:text-foreground",
                  )}
                >
                  {kind === "goal" ? "Goal" : "Milestone"}
                </button>
              ))}
            </div>
          </fieldset>
          <div className="space-y-2">
            <Label htmlFor={field("title")}>Title</Label>
            <Input
              id={field("title")}
              value={draft.title}
              onChange={(event) => set({ title: event.target.value })}
              placeholder={draft.kind === "milestone" ? "e.g. First loaf with an open crumb" : "e.g. Bake for friends once a month"}
              maxLength={200}
              required
              autoFocus
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor={field("success")}>What it would look like</Label>
            <Textarea
              id={field("success")}
              value={draft.successDescription}
              onChange={(event) => set({ successDescription: event.target.value })}
              placeholder="In your own words, optional"
              rows={2}
              maxLength={2000}
            />
          </div>
          <div className="flex items-start justify-between gap-3 rounded-md border p-3">
            <div>
              <Label htmlFor={field("measurable")}>Track it with a number</Label>
              <p className="text-xs text-muted-foreground">Only if a number helps. Progress is shown only for numeric targets.</p>
            </div>
            <Switch id={field("measurable")} checked={draft.measurable} onCheckedChange={(measurable) => set({ measurable })} />
          </div>
          {draft.measurable ? (
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor={field("target")}>Target</Label>
                <Input id={field("target")} inputMode="decimal" value={draft.targetValue} onChange={(event) => set({ targetValue: event.target.value })} placeholder="e.g. 12" required />
              </div>
              <div className="space-y-2">
                <Label htmlFor={field("unit")}>Unit</Label>
                <Input id={field("unit")} value={draft.unit} onChange={(event) => set({ unit: event.target.value })} placeholder="e.g. loaves" maxLength={40} />
              </div>
              <div className="space-y-2">
                <Label htmlFor={field("baseline")}>Starting point</Label>
                <Input id={field("baseline")} inputMode="decimal" value={draft.baselineValue} onChange={(event) => set({ baselineValue: event.target.value })} placeholder="Optional, 0 if blank" />
              </div>
              {goal ? null : (
                <div className="space-y-2">
                  <Label htmlFor={field("current")}>Where you are now</Label>
                  <Input id={field("current")} inputMode="decimal" value={draft.currentValue} onChange={(event) => set({ currentValue: event.target.value })} placeholder="Optional" />
                </div>
              )}
              {invalidNumber ? (
                <p role="alert" className="text-xs text-destructive sm:col-span-2">
                  Use plain numbers, like 12 or 3.5.
                </p>
              ) : null}
            </div>
          ) : null}
          <div className="space-y-2">
            <Label htmlFor={field("date")}>Target date</Label>
            <Input id={field("date")} type="date" value={draft.targetDate} onChange={(event) => set({ targetDate: event.target.value })} />
          </div>
        </form>
        <DialogFooter>
          <Button variant="outline" type="button" onClick={() => setOpen(false)} disabled={pending}>
            Cancel
          </Button>
          <Button
            type="submit"
            form={formId}
            disabled={pending || !draft.title.trim() || invalidNumber || (draft.measurable && !draft.targetValue.trim())}
          >
            {pending ? "Saving…" : goal ? "Save" : "Add"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function ObservationDialog({
  goal,
  threadId,
  timeZone,
  open,
  onOpenChange,
}: {
  goal: GoalView;
  threadId: string;
  timeZone: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const formId = useId();
  const { pending, run } = useLifeAction();
  const [value, setValue] = useState("");
  const [note, setNote] = useState("");
  const [isEstimate, setIsEstimate] = useState(false);
  const [date, setDate] = useState(todayInput(timeZone));
  const parsed = parseNumber(value);
  const numeric = parsed === "invalid" ? null : parsed;
  const canSave = parsed !== "invalid" && (numeric !== null || note.trim().length > 0);

  function submit(event: React.FormEvent) {
    event.preventDefault();
    if (!canSave) return;
    run(
      () =>
        addGoalObservationAction(goal.id, threadId, {
          value: numeric,
          note: note.trim() || null,
          isEstimate,
          observedAt: dayToInstant(date, timeZone),
        }),
      {
        success: "Noted",
        onSuccess: () => {
          onOpenChange(false);
          setValue("");
          setNote("");
          setIsEstimate(false);
        },
      },
    );
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="font-mono">Note where things are</DialogTitle>
          <DialogDescription>{goal.title}</DialogDescription>
        </DialogHeader>
        <form id={formId} onSubmit={submit} className="space-y-4">
          {goal.measurable ? (
            <div className="space-y-2">
              <Label htmlFor={`${formId}-value`}>Value{goal.unit ? ` (${goal.unit})` : ""}</Label>
              <Input
                id={`${formId}-value`}
                inputMode="decimal"
                value={value}
                onChange={(event) => setValue(event.target.value)}
                placeholder={goal.targetValue !== null ? `Target ${formatNumber(goal.targetValue, goal.unit)}` : undefined}
                autoFocus
                aria-invalid={parsed === "invalid"}
              />
            </div>
          ) : null}
          <div className="space-y-2">
            <Label htmlFor={`${formId}-note`}>Note</Label>
            <Textarea
              id={`${formId}-note`}
              value={note}
              onChange={(event) => setNote(event.target.value)}
              placeholder="e.g. Felt easier than last month"
              rows={3}
              maxLength={1000}
              autoFocus={!goal.measurable}
            />
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor={`${formId}-date`}>Date</Label>
              <Input id={`${formId}-date`} type="date" value={date} onChange={(event) => setDate(event.target.value)} />
            </div>
            <div className="flex items-center justify-between gap-3 pt-6">
              <Label htmlFor={`${formId}-estimate`}>This is an estimate</Label>
              <Switch id={`${formId}-estimate`} checked={isEstimate} onCheckedChange={setIsEstimate} />
            </div>
          </div>
        </form>
        <DialogFooter>
          <Button variant="outline" type="button" onClick={() => onOpenChange(false)} disabled={pending}>
            Cancel
          </Button>
          <Button type="submit" form={formId} disabled={pending || !canSave}>
            {pending ? "Saving…" : "Save"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function GoalStatusDialog({
  goal,
  threadId,
  status,
  onClose,
}: {
  goal: GoalView;
  threadId: string;
  status: GoalStatus | null;
  onClose: () => void;
}) {
  const id = useId();
  const { pending, run } = useLifeAction();
  const [note, setNote] = useState("");
  return (
    <Dialog
      open={status !== null}
      onOpenChange={(open) => {
        if (!open) {
          onClose();
          setNote("");
        }
      }}
    >
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="font-mono">Mark as {status ? GOAL_STATUS_LABELS[status] : ""}</DialogTitle>
          <DialogDescription>{status ? STATUS_HELP[status] : ""}</DialogDescription>
        </DialogHeader>
        <div className="space-y-2">
          <Label htmlFor={id}>A note (optional)</Label>
          <Textarea
            id={id}
            value={note}
            onChange={(event) => setNote(event.target.value)}
            rows={3}
            maxLength={1000}
            placeholder="e.g. Changed the aim to something that fits the season"
          />
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose} disabled={pending}>
            Cancel
          </Button>
          <Button
            disabled={pending || !status}
            onClick={() =>
              status &&
              run(
                () =>
                  updateGoalAction(goal.id, threadId, {
                    status,
                    statusNote: note.trim() || null,
                    expectedVersion: goal.version,
                  }),
                {
                  success: `Marked as ${GOAL_STATUS_LABELS[status]}`,
                  onSuccess: () => {
                    setNote("");
                    onClose();
                  },
                },
              )
            }
          >
            {pending ? "Saving…" : "Save"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function GoalItem({ goal, threadId, timeZone }: { goal: GoalView; threadId: string; timeZone: string }) {
  const { pending, run } = useLifeAction();
  const [observing, setObserving] = useState(false);
  const [nextStatus, setNextStatus] = useState<GoalStatus | null>(null);
  const settled = goal.status === "achieved" || goal.status === "let_go";

  return (
    <li className={cn("rounded-lg border bg-card p-4", settled && "bg-muted/30")}>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 space-y-1">
          <div className="flex flex-wrap items-center gap-1.5">
            {goal.kind === "milestone" ? (
              <Badge variant="outline" className="gap-1 text-xs font-normal">
                <Flag className="h-3 w-3" aria-hidden />
                Milestone
              </Badge>
            ) : null}
            <Badge variant="outline" className="text-xs font-normal">
              {GOAL_STATUS_LABELS[goal.status as GoalStatus] ?? goal.status}
            </Badge>
            <SourceBadge source={goal.source} />
          </div>
          <h3 className="font-medium leading-snug break-words">{goal.title}</h3>
          {goal.successDescription ? <p className="text-sm text-muted-foreground whitespace-pre-wrap">{goal.successDescription}</p> : null}
        </div>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" size="icon" className="h-8 w-8 shrink-0" aria-label={`Options for ${goal.title}`}>
              <MoreHorizontal className="h-4 w-4" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-52">
            <DropdownMenuItem onSelect={() => setObserving(true)}>
              <NotebookPen className="mr-2 h-4 w-4" aria-hidden />
              Note where things are
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuLabel className="text-xs font-normal text-muted-foreground">Mark as</DropdownMenuLabel>
            {GOAL_STATUSES.filter((status) => status !== goal.status).map((status) => (
              <DropdownMenuItem key={status} onSelect={() => setNextStatus(status)}>
                {GOAL_STATUS_LABELS[status]}
              </DropdownMenuItem>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>
      </div>

      {goal.measurable ? (
        <div className="mt-3 space-y-1.5">
          <p className="text-sm">
            {goal.currentValue !== null ? (
              <>
                {formatNumber(goal.currentValue, goal.unit)}{" "}
                <span className="text-muted-foreground">of {formatNumber(goal.targetValue, goal.unit)}</span>
              </>
            ) : (
              <span className="text-muted-foreground">Target {formatNumber(goal.targetValue, goal.unit)}</span>
            )}
            {goal.baselineValue !== null ? (
              <span className="text-muted-foreground"> · started at {formatNumber(goal.baselineValue, goal.unit)}</span>
            ) : null}
          </p>
          {goal.progress !== null ? (
            <Progress value={Math.round(goal.progress * 100)} className="h-1.5" aria-label={`${Math.round(goal.progress * 100)}% of the way`} />
          ) : null}
        </div>
      ) : null}

      <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-xs text-muted-foreground">
        {goal.targetDate ? <span>Aiming for {formatLifeDate(goal.targetDate, timeZone)}</span> : null}
        {goal.achievedAt ? <span>Achieved {formatLifeDate(goal.achievedAt, timeZone)}</span> : null}
      </div>
      {goal.statusNote ? <p className="mt-2 border-l-2 pl-3 text-sm italic text-muted-foreground">{goal.statusNote}</p> : null}

      {goal.observations.length ? (
        <ul className="mt-3 space-y-1.5 border-t pt-3" aria-label="Recent notes">
          {goal.observations.slice(0, 3).map((observation) => (
            <li key={observation.id} className="flex flex-wrap items-baseline gap-x-2 text-xs">
              <span className="text-muted-foreground">{formatLifeDate(observation.observedAt, timeZone)}</span>
              {observation.value !== null ? <span className="font-medium">{formatNumber(observation.value, goal.unit)}</span> : null}
              {observation.isEstimate ? <span className="text-muted-foreground">(estimate)</span> : null}
              {observation.note ? <span className="text-muted-foreground">{observation.note}</span> : null}
              <SourceBadge source={observation.source} />
            </li>
          ))}
        </ul>
      ) : null}

      <div className="mt-3 flex flex-wrap gap-1">
        <Button variant="ghost" size="sm" className="h-8 px-2 text-muted-foreground" onClick={() => setObserving(true)}>
          <NotebookPen className="mr-1.5 h-3.5 w-3.5" aria-hidden />
          Note progress
        </Button>
        <GoalDialog
          threadId={threadId}
          timeZone={timeZone}
          goal={goal}
          trigger={
            <Button variant="ghost" size="sm" className="h-8 px-2 text-muted-foreground">
              <Pencil className="mr-1.5 h-3.5 w-3.5" aria-hidden />
              Edit
            </Button>
          }
        />
        <ConfirmDialog
          title={`Delete “${goal.title}”?`}
          description="This removes it and its notes. If it simply stopped mattering, you can mark it Let go instead and keep the record."
          confirmLabel="Delete"
          pending={pending}
          onConfirm={(close) => run(() => deleteGoalAction(goal.id, threadId), { success: "Deleted", onSuccess: close })}
          trigger={
            <Button variant="ghost" size="sm" className="h-8 px-2 text-muted-foreground hover:text-destructive">
              <Trash2 className="mr-1.5 h-3.5 w-3.5" aria-hidden />
              Delete
            </Button>
          }
        />
      </div>

      <ObservationDialog goal={goal} threadId={threadId} timeZone={timeZone} open={observing} onOpenChange={setObserving} />
      <GoalStatusDialog goal={goal} threadId={threadId} status={nextStatus} onClose={() => setNextStatus(null)} />
    </li>
  );
}

export function GoalsSection({ goals, threadId, timeZone }: { goals: GoalView[]; threadId: string; timeZone: string }) {
  return (
    <section aria-labelledby="goals-heading" className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 id="goals-heading" className="font-mono text-base font-semibold">
            Goals and milestones
          </h2>
          <p className="text-xs text-muted-foreground">Optional. Change them whenever life does.</p>
        </div>
        <GoalDialog
          threadId={threadId}
          timeZone={timeZone}
          trigger={
            <Button variant="outline" size="sm">
              <Plus className="mr-1.5 h-4 w-4" aria-hidden />
              Add
            </Button>
          }
        />
      </div>
      {goals.length ? (
        <ul className="space-y-3">
          {goals.map((goal) => (
            <GoalItem key={goal.id} goal={goal} threadId={threadId} timeZone={timeZone} />
          ))}
        </ul>
      ) : (
        <p className="rounded-lg border border-dashed p-4 text-sm text-muted-foreground">
          No goals here, and that is fine. Some threads are simply lived.
        </p>
      )}
    </section>
  );
}
