"use client";

import { useId, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Check, Link2, Pencil, Plus, Repeat, ShieldCheck, Trash2, X } from "lucide-react";
import { toast } from "sonner";
import { friendlyError } from "@/components/life/friendly-error";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Separator } from "@/components/ui/separator";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Textarea } from "@/components/ui/textarea";
import {
  addEvidenceAction,
  deleteEvidenceAction,
  deleteOutcomeAction,
  resolvePendingAction,
  updateOutcomeAction,
} from "@/actions/life";
import { getOutcomeAction } from "@/actions/life-ui-b";
import { EVIDENCE_KINDS, EVIDENCE_KIND_LABELS, type EvidenceKind } from "@/lib/life/constants";
import { OutcomeStatusBadge, SourceBadge, VisibilityBadge } from "@/components/life/badges";
import { ExternalLink, SafeMarkdown } from "@/components/life/safe-markdown";
import { formatDateRange, formatLifeDate } from "@/components/life/format";
import { Field, isHttpUrl, NativeSelect } from "./fields";
import { categoryLabel, ContributionBadge, ImpactLine, outcomeStatusHint } from "./outcome-display";
import { OutcomeForm } from "./outcome-form";
import { useDiscardGuard, useReturnFocus } from "@/components/life/writing-guard";
import type { DomainOption, OutcomeItem, ThreadOption } from "./types";

type Props = {
  outcome: OutcomeItem | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Called with the fresh record after a change, or null after deletion. */
  onChange: (id: string, outcome: OutcomeItem | null) => void;
  threads: ThreadOption[];
  domains: DomainOption[];
  timeZone: string;
  /** Open straight into the edit form, so the person can correct fields before confirming. */
  editOnOpen?: boolean;
};

/** Plain wording for setting an outcome aside, shared with the Waiting for you page. */
export const DISMISS_OUTCOME_LABEL = "Dismiss";
export const DISMISS_OUTCOME_HINT = "Didn't happen, or not worth keeping.";

export function OutcomeDetailSheet({ outcome, open, onOpenChange, onChange, threads, domains, timeZone, editOnOpen = false }: Props) {
  const router = useRouter();
  const [editingId, setEditingId] = useState<string | null>(null);
  const [autoEditedId, setAutoEditedId] = useState<string | null>(null);
  const [dirty, setDirty] = useState(false);
  const returnFocus = useReturnFocus();
  // Opening for a correction goes straight to the form, once per opening.
  if (editOnOpen && open && outcome && autoEditedId !== outcome.id) {
    setAutoEditedId(outcome.id);
    setEditingId(outcome.id);
  }
  const editing = outcome !== null && editingId === outcome.id;
  const guard = useDiscardGuard(editing && dirty);

  function stopEditing() {
    setEditingId(null);
    setDirty(false);
  }

  return (
    <Sheet
      open={open}
      onOpenChange={(next) => {
        if (next) return onOpenChange(true);
        guard.requestClose(() => {
          stopEditing();
          setAutoEditedId(null);
          onOpenChange(false);
        });
      }}
    >
      <SheetContent className="w-full overflow-y-auto sm:max-w-xl" {...returnFocus}>
        {guard.dialog}
        {outcome ? (
          <>
            <SheetHeader className="pr-10">
              <SheetTitle className="font-mono text-lg leading-snug [overflow-wrap:anywhere]">{editing ? "Edit outcome" : outcome.title}</SheetTitle>
              <SheetDescription>{editing ? "Change anything; nothing here is graded." : outcomeStatusHint(outcome.status)}</SheetDescription>
            </SheetHeader>
            <div className="px-4 pb-8">
              {editing ? (
                <OutcomeForm
                  initial={outcome}
                  threads={threads}
                  domains={domains}
                  timeZone={timeZone}
                  onDirtyChange={setDirty}
                  onCancel={() => guard.requestClose(stopEditing)}
                  onDone={async (result) => {
                    stopEditing();
                    router.refresh();
                    if (result.kind === "updated" && result.outcome) onChange(outcome.id, result.outcome);
                    else {
                      const fresh = await getOutcomeAction(outcome.id);
                      if (fresh.ok) onChange(outcome.id, fresh.data as unknown as OutcomeItem);
                    }
                  }}
                />
              ) : (
                <OutcomeDetailBody
                  outcome={outcome}
                  threads={threads}
                  domains={domains}
                  timeZone={timeZone}
                  onEdit={() => setEditingId(outcome.id)}
                  onChange={onChange}
                  onClose={() => onOpenChange(false)}
                />
              )}
            </div>
          </>
        ) : (
          <SheetHeader>
            <SheetTitle>Outcome</SheetTitle>
            <SheetDescription>Loading…</SheetDescription>
          </SheetHeader>
        )}
      </SheetContent>
    </Sheet>
  );
}

function OutcomeDetailBody({
  outcome,
  threads,
  domains,
  timeZone,
  onEdit,
  onChange,
  onClose,
}: {
  outcome: OutcomeItem;
  threads: ThreadOption[];
  domains: DomainOption[];
  timeZone: string;
  onEdit: () => void;
  onChange: Props["onChange"];
  onClose: () => void;
}) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [confirmDelete, setConfirmDelete] = useState(false);
  const deleteFocus = useReturnFocus();
  const threadById = new Map(threads.map((thread) => [thread.id, thread]));
  const domainById = new Map(domains.map((domain) => [domain.id, domain]));
  const hasEvidence = outcome.evidence.length > 0;

  function refresh() {
    return getOutcomeAction(outcome.id).then((fresh) => {
      if (fresh.ok) onChange(outcome.id, fresh.data as unknown as OutcomeItem);
      router.refresh();
    });
  }

  function resolve(action: "confirm" | "verify" | "dismiss", message: string) {
    startTransition(async () => {
      const result = await resolvePendingAction({ entityType: "outcome", id: outcome.id, action });
      if (!result.ok) return void toast.error(friendlyError(result.error));
      toast.success(message);
      await refresh();
    });
  }

  function markHappened() {
    startTransition(async () => {
      const result = await updateOutcomeAction(outcome.id, { status: "confirmed", expectedVersion: outcome.version });
      if (!result.ok) return void toast.error(friendlyError(result.error));
      toast.success("Marked as happened");
      await refresh();
    });
  }

  function remove() {
    startTransition(async () => {
      const result = await deleteOutcomeAction(outcome.id);
      if (!result.ok) return void toast.error(friendlyError(result.error));
      toast.success("Outcome deleted");
      setConfirmDelete(false);
      onChange(outcome.id, null);
      onClose();
      router.refresh();
    });
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-1.5">
        <OutcomeStatusBadge status={outcome.status} />
        <ContributionBadge contribution={outcome.contribution} />
        <SourceBadge source={outcome.source} />
        <VisibilityBadge visibility={outcome.visibility} />
        {outcome.corroborations > 0 ? (
          <Badge variant="outline" className="gap-1 text-xs font-normal">
            <Repeat className="h-3 w-3" aria-hidden />
            Reported {outcome.corroborations + 1} times
          </Badge>
        ) : null}
      </div>

      {outcome.status === "reported" ? (
        <section aria-label="Your decision" className="space-y-3 rounded-md border border-amber-500/40 bg-amber-500/5 p-4">
          <p className="text-sm">
            {outcome.source.label ?? "An agent"} reported this. It stays a claim until you say otherwise.
          </p>
          <div className="flex flex-wrap gap-2">
            <Button size="sm" onClick={() => resolve("confirm", "Confirmed")} disabled={isPending}>
              <Check /> Yes, this happened
            </Button>
            <Button
              size="sm"
              variant="outline"
              onClick={() => resolve("verify", "Verified")}
              disabled={isPending || !hasEvidence}
              aria-describedby={hasEvidence ? undefined : `verify-hint-${outcome.id}`}
            >
              <ShieldCheck /> Verify with evidence
            </Button>
            <Button
              size="sm"
              variant="ghost"
              onClick={() => resolve("dismiss", "Dismissed")}
              disabled={isPending}
              aria-describedby={`dismiss-hint-${outcome.id}`}
            >
              <X /> {DISMISS_OUTCOME_LABEL}
            </Button>
          </div>
          <p id={`dismiss-hint-${outcome.id}`} className="text-xs text-muted-foreground">
            {DISMISS_OUTCOME_LABEL}: {DISMISS_OUTCOME_HINT.charAt(0).toLowerCase() + DISMISS_OUTCOME_HINT.slice(1)}
          </p>
          {!hasEvidence ? (
            <p id={`verify-hint-${outcome.id}`} className="text-xs text-muted-foreground">
              Verifying needs at least one piece of evidence. Add a link below first.
            </p>
          ) : null}
        </section>
      ) : null}

      {outcome.status === "planned" ? (
        <div className="flex flex-wrap gap-2">
          <Button size="sm" onClick={markHappened} disabled={isPending}>
            <Check /> It happened
          </Button>
          <Button size="sm" variant="ghost" onClick={() => resolve("dismiss", "Set aside")} disabled={isPending}>
            Let it go
          </Button>
        </div>
      ) : null}

      {outcome.status === "confirmed" && hasEvidence ? (
        <Button size="sm" variant="outline" onClick={() => resolve("verify", "Verified")} disabled={isPending}>
          <ShieldCheck /> Mark as verified
        </Button>
      ) : null}

      {outcome.status === "dismissed" ? (
        <Button size="sm" variant="outline" onClick={() => resolve("confirm", "Restored")} disabled={isPending}>
          <Check /> It did happen after all
        </Button>
      ) : null}

      <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-sm">
        <dt className="text-muted-foreground">When</dt>
        <dd>{formatDateRange(outcome.occurredAt, outcome.occurredEndAt, timeZone, outcome.datePrecision)}</dd>
        <dt className="text-muted-foreground">Category</dt>
        <dd>{categoryLabel(outcome.category)}</dd>
        {outcome.threadIds.length ? (
          <>
            <dt className="text-muted-foreground">Threads</dt>
            <dd className="flex flex-wrap gap-x-3 gap-y-1">
              {outcome.threadIds.map((id) => (
                <Link key={id} href={`/threads/${id}`} className="text-primary underline-offset-2 hover:underline">
                  {threadById.get(id)?.title ?? "A thread"}
                </Link>
              ))}
            </dd>
          </>
        ) : null}
        {outcome.domainIds.length ? (
          <>
            <dt className="text-muted-foreground">Domains</dt>
            <dd className="flex flex-wrap gap-1.5">
              {outcome.domainIds.map((id) => {
                const domain = domainById.get(id);
                return (
                  <Badge key={id} variant="outline" className="gap-1 text-xs font-normal">
                    <span className="h-2 w-2 rounded-full" style={{ backgroundColor: domain?.color }} aria-hidden />
                    {domain?.name ?? "A domain"}
                  </Badge>
                );
              })}
            </dd>
          </>
        ) : null}
        {outcome.impact ? (
          <>
            <dt className="text-muted-foreground">Impact</dt>
            <dd>
              <ImpactLine impact={outcome.impact} />
            </dd>
          </>
        ) : null}
        {outcome.confirmedAt ? (
          <>
            <dt className="text-muted-foreground">Confirmed</dt>
            <dd>{formatLifeDate(outcome.confirmedAt, timeZone)}</dd>
          </>
        ) : null}
      </dl>

      {outcome.description ? <TextBlock label="Description" text={outcome.description} /> : null}
      {outcome.significance ? <TextBlock label="Why it matters" text={outcome.significance} /> : null}
      {outcome.reflection ? <TextBlock label="Reflection" text={outcome.reflection} /> : null}

      <Separator />

      <EvidenceSection outcome={outcome} timeZone={timeZone} onChanged={refresh} />

      <Separator />

      <div className="flex flex-wrap gap-2">
        <Button variant="outline" size="sm" onClick={onEdit} disabled={isPending}>
          <Pencil /> Edit
        </Button>
        <Button variant="ghost" size="sm" className="text-destructive hover:text-destructive" onClick={() => setConfirmDelete(true)}>
          <Trash2 /> Delete
        </Button>
      </div>

      <Dialog open={confirmDelete} onOpenChange={setConfirmDelete}>
        <DialogContent {...deleteFocus}>
          <DialogHeader>
            <DialogTitle>Delete this outcome?</DialogTitle>
            <DialogDescription>
              “{outcome.title}”, its evidence and its history will be removed for good. If it simply did not happen, you could
              dismiss it instead.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setConfirmDelete(false)} disabled={isPending}>
              Keep it
            </Button>
            <Button variant="destructive" onClick={remove} disabled={isPending}>
              {isPending ? "Deleting…" : "Delete"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function TextBlock({ label, text }: { label: string; text: string }) {
  return (
    <section className="space-y-1">
      <h3 className="text-xs font-medium uppercase tracking-wide text-muted-foreground">{label}</h3>
      <SafeMarkdown>{text}</SafeMarkdown>
    </section>
  );
}

function EvidenceSection({
  outcome,
  timeZone,
  onChanged,
}: {
  outcome: OutcomeItem;
  timeZone: string;
  onChanged: () => Promise<void>;
}) {
  const id = useId();
  const [isPending, startTransition] = useTransition();
  const [adding, setAdding] = useState(false);
  const [pendingRemoval, setPendingRemoval] = useState<string | null>(null);
  const [kind, setKind] = useState<EvidenceKind>("url");
  const [title, setTitle] = useState("");
  const [url, setUrl] = useState("");
  const [description, setDescription] = useState("");

  function add(event: React.FormEvent) {
    event.preventDefault();
    if (url.trim() && !isHttpUrl(url.trim())) return toast.error("Links need to start with http:// or https://");
    if (!url.trim() && !title.trim() && !description.trim() && kind !== "user_confirmation") {
      return toast.error("Add a link, a title or a short description");
    }
    startTransition(async () => {
      const result = await addEvidenceAction(
        { outcomeId: outcome.id },
        { kind, title: title.trim() || undefined, url: url.trim() || undefined, description: description.trim() || undefined },
      );
      if (!result.ok) return void toast.error(friendlyError(result.error));
      toast.success("Evidence added");
      setTitle("");
      setUrl("");
      setDescription("");
      setAdding(false);
      await onChanged();
    });
  }

  function remove(evidenceId: string) {
    startTransition(async () => {
      const result = await deleteEvidenceAction(evidenceId);
      if (!result.ok) return void toast.error(friendlyError(result.error));
      toast.success("Evidence removed");
      setPendingRemoval(null);
      await onChanged();
    });
  }

  return (
    <section className="space-y-3" aria-labelledby={`${id}-heading`}>
      <div className="flex items-center justify-between gap-2">
        <h3 id={`${id}-heading`} className="font-mono text-sm font-semibold">
          Evidence
        </h3>
        {!adding ? (
          <Button size="sm" variant="outline" onClick={() => setAdding(true)}>
            <Plus /> Add
          </Button>
        ) : null}
      </div>

      {outcome.evidence.length === 0 && !adding ? (
        <p className="text-sm text-muted-foreground">No evidence yet. That is fine; your word counts.</p>
      ) : null}

      <ul className="space-y-2">
        {outcome.evidence.map((item) => (
          <li key={item.id} className="flex items-start gap-2 rounded-md border p-3 text-sm">
            <Link2 className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" aria-hidden />
            <div className="min-w-0 flex-1 space-y-1">
              {item.url ? (
                <ExternalLink href={item.url} className="[overflow-wrap:anywhere]">
                  {item.title || item.url}
                </ExternalLink>
              ) : (
                <span className="font-medium">{item.title || EVIDENCE_KIND_LABELS[item.kind as EvidenceKind] || item.kind}</span>
              )}
              {item.description ? <p className="break-words text-muted-foreground">{item.description}</p> : null}
              <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                <span>{EVIDENCE_KIND_LABELS[item.kind as EvidenceKind] ?? item.kind}</span>
                <span aria-hidden>·</span>
                <span>{formatLifeDate(item.capturedAt, timeZone)}</span>
                <SourceBadge source={item.source} />
              </div>
            </div>
            {pendingRemoval === item.id ? (
              <div className="flex shrink-0 gap-1">
                <Button size="xs" variant="destructive" onClick={() => remove(item.id)} disabled={isPending}>
                  Remove
                </Button>
                <Button size="xs" variant="ghost" onClick={() => setPendingRemoval(null)} disabled={isPending}>
                  Keep
                </Button>
              </div>
            ) : (
              <Button
                size="icon-sm"
                variant="ghost"
                aria-label={`Remove evidence ${item.title || item.url || ""}`.trim()}
                onClick={() => setPendingRemoval(item.id)}
              >
                <X />
              </Button>
            )}
          </li>
        ))}
      </ul>

      {outcome.status === "verified" && outcome.evidence.length === 1 ? (
        <p className="text-xs text-muted-foreground">Removing the last piece of evidence moves this back to confirmed.</p>
      ) : null}

      {adding ? (
        <form onSubmit={add} className="space-y-3 rounded-md border p-3">
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Kind" htmlFor={`${id}-kind`}>
              <NativeSelect id={`${id}-kind`} value={kind} onChange={(event) => setKind(event.target.value as EvidenceKind)}>
                {EVIDENCE_KINDS.map((value) => (
                  <option key={value} value={value}>
                    {EVIDENCE_KIND_LABELS[value]}
                  </option>
                ))}
              </NativeSelect>
            </Field>
            <Field label="Title" htmlFor={`${id}-title`}>
              <Input id={`${id}-title`} value={title} onChange={(event) => setTitle(event.target.value)} maxLength={200} />
            </Field>
          </div>
          <Field label="Link" htmlFor={`${id}-url`}>
            <Input
              id={`${id}-url`}
              type="url"
              placeholder="https://example.com/…"
              value={url}
              onChange={(event) => setUrl(event.target.value)}
              maxLength={2000}
            />
          </Field>
          <Field label="Note (optional)" htmlFor={`${id}-description`}>
            <Textarea
              id={`${id}-description`}
              value={description}
              onChange={(event) => setDescription(event.target.value)}
              rows={2}
              maxLength={2000}
            />
          </Field>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" size="sm" onClick={() => setAdding(false)} disabled={isPending}>
              Cancel
            </Button>
            <Button type="submit" size="sm" disabled={isPending}>
              {isPending ? "Adding…" : "Add evidence"}
            </Button>
          </div>
        </form>
      ) : null}
    </section>
  );
}
