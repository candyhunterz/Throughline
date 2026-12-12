"use client";

import { useId, useState } from "react";
import { useRouter } from "next/navigation";
import { Bot, Check, Pencil, Trash2, X } from "lucide-react";
import { deleteThreadAction, resolvePendingAction } from "@/actions/life";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { THREAD_STATUSES, THREAD_STATUS_LABELS, type ThreadStatus } from "@/lib/life/constants";
import { ConfirmDialog } from "../confirm-dialog";
import { useLifeAction } from "../use-life-action";
import { useThreadEditor } from "./thread-editor";

const STATUS_HELP: Record<ThreadStatus, string> = {
  exploring: "Trying it out, seeing where it goes.",
  active: "Something you are putting time into now.",
  ongoing: "A steady part of life without an end point.",
  paused: "Set down for now. Resting is not quitting.",
  completed: "It reached a natural end.",
  archived: "Kept for the record, out of everyday views.",
};

export function ThreadTitle({ title }: { title: string }) {
  const id = useId();
  const { save, pending } = useThreadEditor();
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(title);

  function commit() {
    const next = draft.trim();
    if (!next) return;
    if (next === title) return setEditing(false);
    save({ title: next }, { onSuccess: () => setEditing(false), success: "Title saved" });
  }

  if (editing) {
    return (
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
        <label htmlFor={id} className="sr-only">
          Thread title
        </label>
        <Input
          id={id}
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter") {
              event.preventDefault();
              commit();
            } else if (event.key === "Escape") {
              setEditing(false);
            }
          }}
          maxLength={160}
          autoFocus
          className="font-mono text-lg font-bold"
        />
        <div className="flex gap-2">
          <Button size="sm" onClick={commit} disabled={pending || !draft.trim()}>
            Save
          </Button>
          <Button size="sm" variant="ghost" onClick={() => setEditing(false)}>
            Cancel
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="group flex items-start gap-2">
      <h1 className="font-mono text-2xl font-bold tracking-tight [overflow-wrap:anywhere]">{title}</h1>
      <Button
        variant="ghost"
        size="icon"
        className="mt-0.5 h-8 w-8 shrink-0 text-muted-foreground opacity-70 group-hover:opacity-100 focus-visible:opacity-100"
        onClick={() => {
          setDraft(title);
          setEditing(true);
        }}
        aria-label="Edit title"
      >
        <Pencil className="h-4 w-4" />
      </Button>
    </div>
  );
}

/** Changing status opens a short step for an optional note, which is kept in the thread's history. */
export function StatusControl({ status }: { status: string }) {
  const id = useId();
  const { save, pending } = useThreadEditor();
  const [next, setNext] = useState<ThreadStatus | null>(null);
  const [note, setNote] = useState("");

  return (
    <div className="space-y-1.5">
      <Label htmlFor={id}>Status</Label>
      <Select
        value={status}
        onValueChange={(value) => {
          if (value === status) return;
          setNote("");
          setNext(value as ThreadStatus);
        }}
      >
        <SelectTrigger id={id} className="w-full" aria-describedby={`${id}-help`}>
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {THREAD_STATUSES.map((value) => (
            <SelectItem key={value} value={value}>
              {THREAD_STATUS_LABELS[value]}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      <p id={`${id}-help`} className="text-xs text-muted-foreground">
        {STATUS_HELP[status as ThreadStatus] ?? ""}
      </p>

      <Dialog open={next !== null} onOpenChange={(open) => !open && setNext(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="font-mono">Mark as {next ? THREAD_STATUS_LABELS[next] : ""}</DialogTitle>
            <DialogDescription>{next ? STATUS_HELP[next] : ""}</DialogDescription>
          </DialogHeader>
          <div className="space-y-2">
            <Label htmlFor={`${id}-note`}>A note for your history (optional)</Label>
            <Textarea
              id={`${id}-note`}
              value={note}
              onChange={(event) => setNote(event.target.value)}
              placeholder="e.g. Taking a break while the evenings are busy"
              rows={3}
              maxLength={500}
            />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setNext(null)} disabled={pending}>
              Cancel
            </Button>
            <Button
              disabled={pending || !next}
              onClick={() =>
                next &&
                save(
                  { status: next, ...(note.trim() ? { changeNote: note.trim() } : {}) },
                  { success: `Marked as ${THREAD_STATUS_LABELS[next]}`, onSuccess: () => setNext(null) },
                )
              }
            >
              {pending ? "Saving…" : "Save"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

export function DeleteThreadButton({ threadId, title }: { threadId: string; title: string }) {
  const router = useRouter();
  const { pending, run } = useLifeAction();
  return (
    <ConfirmDialog
      title={`Delete “${title}”?`}
      description="This removes the thread, its goals and its history. Linked outcomes, activities, events and reflections stay, just unlinked. If you might want it later, mark it Archived instead."
      confirmLabel="Delete thread"
      pending={pending}
      onConfirm={(close) =>
        run(() => deleteThreadAction(threadId), {
          success: "Thread deleted",
          refresh: false,
          onSuccess: () => {
            close();
            router.push("/threads");
          },
        })
      }
      trigger={
        <Button variant="ghost" size="sm" className="text-muted-foreground hover:text-destructive">
          <Trash2 className="mr-1.5 h-3.5 w-3.5" aria-hidden />
          Delete thread
        </Button>
      }
    />
  );
}

/** Shown on threads an agent suggested that the person has not confirmed yet. */
export function ProposedBanner({
  threadId,
  sourceLabel,
  dismissed = false,
}: {
  threadId: string;
  sourceLabel: string | null;
  dismissed?: boolean;
}) {
  const router = useRouter();
  const { pending, run } = useLifeAction();
  return (
    <div
      role="status"
      className="mb-6 flex flex-col gap-3 rounded-lg border border-amber-500/40 bg-amber-500/5 p-4 sm:flex-row sm:items-center sm:justify-between"
    >
      <p className="flex items-start gap-2 text-sm">
        <Bot className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-300" aria-hidden />
        {dismissed ? (
          <span>You dismissed this suggested thread. It stays out of your lists unless you keep it after all.</span>
        ) : (
          <span>
            {sourceLabel ? <strong className="font-medium">{sourceLabel}</strong> : "An agent"} suggested this thread. Keep it
            if it belongs in your life; dismiss it if not.
          </span>
        )}
      </p>
      <div className="flex shrink-0 gap-2">
        <Button
          size="sm"
          disabled={pending}
          onClick={() => run(() => resolvePendingAction({ entityType: "thread", id: threadId, action: "confirm" }), { success: "Thread kept" })}
        >
          <Check className="mr-1.5 h-3.5 w-3.5" aria-hidden />
          {dismissed ? "Keep it after all" : "Confirm"}
        </Button>
        {dismissed ? null : (
        <Button
          size="sm"
          variant="outline"
          disabled={pending}
          onClick={() =>
            run(() => resolvePendingAction({ entityType: "thread", id: threadId, action: "dismiss" }), {
              success: "Thread dismissed",
              refresh: false,
              onSuccess: () => router.push("/threads"),
            })
          }
        >
          <X className="mr-1.5 h-3.5 w-3.5" aria-hidden />
          Dismiss
        </Button>
        )}
      </div>
    </div>
  );
}
