"use client";

import { useId, useState } from "react";
import { ArrowDown, ArrowUp, Archive, ArchiveRestore, Pencil, Plus, Trash2 } from "lucide-react";
import {
  createDomainAction,
  deleteDomainAction,
  reorderDomainsAction,
  updateDomainAction,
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
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { STARTER_DOMAINS } from "@/lib/life/constants";
import { cn } from "@/lib/utils";
import { ConfirmDialog } from "./confirm-dialog";
import { SeedDomainsButton } from "./seed-domains-button";
import { useLifeAction } from "./use-life-action";

export type ManagedDomain = {
  id: string;
  name: string;
  description: string | null;
  color: string;
  icon: string | null;
  archived: boolean;
  version: number;
  counts?: { threads: number; outcomes: number };
};

const PRESET_COLORS = ["#14b8a6", "#0ea5e9", "#6366f1", "#a855f7", "#ec4899", "#f43f5e", "#f59e0b", "#22c55e", "#64748b"];

type DomainDraft = { name: string; description: string; color: string; icon: string };

function DomainForm({
  formId,
  draft,
  onChange,
}: {
  formId: string;
  draft: DomainDraft;
  onChange: (draft: DomainDraft) => void;
}) {
  const field = (name: string) => `${formId}-${name}`;
  return (
    <div className="space-y-4">
      <div className="space-y-2">
        <Label htmlFor={field("name")}>Name</Label>
        <Input
          id={field("name")}
          value={draft.name}
          onChange={(event) => onChange({ ...draft, name: event.target.value })}
          placeholder="e.g. Garden & outdoors"
          maxLength={80}
          required
        />
      </div>
      <div className="grid gap-4 sm:grid-cols-[6rem_1fr]">
        <div className="space-y-2">
          <Label htmlFor={field("icon")}>Icon</Label>
          <Input
            id={field("icon")}
            value={draft.icon}
            onChange={(event) => onChange({ ...draft, icon: event.target.value })}
            placeholder="🌱"
            maxLength={16}
            aria-describedby={field("icon-help")}
          />
          <p id={field("icon-help")} className="text-xs text-muted-foreground">
            An emoji, optional.
          </p>
        </div>
        <fieldset className="space-y-2">
          <legend className="text-sm font-medium">Colour</legend>
          <div className="flex flex-wrap items-center gap-2">
            {PRESET_COLORS.map((color) => (
              <button
                key={color}
                type="button"
                aria-label={`Colour ${color}`}
                aria-pressed={draft.color.toLowerCase() === color}
                onClick={() => onChange({ ...draft, color })}
                className={cn(
                  "h-7 w-7 rounded-full border-2 outline-none transition-transform focus-visible:ring-[3px] focus-visible:ring-ring/50",
                  draft.color.toLowerCase() === color ? "scale-110 border-foreground" : "border-transparent",
                )}
                style={{ backgroundColor: color }}
              />
            ))}
            <label className="flex items-center gap-1 text-xs text-muted-foreground">
              <input
                type="color"
                value={draft.color}
                onChange={(event) => onChange({ ...draft, color: event.target.value })}
                className="h-7 w-9 cursor-pointer rounded border bg-transparent"
                aria-label="Custom colour"
              />
              Custom
            </label>
          </div>
        </fieldset>
      </div>
      <div className="space-y-2">
        <Label htmlFor={field("description")}>Description</Label>
        <Textarea
          id={field("description")}
          value={draft.description}
          onChange={(event) => onChange({ ...draft, description: event.target.value })}
          placeholder="What belongs here, in your own words"
          rows={2}
          maxLength={500}
        />
      </div>
    </div>
  );
}

function DomainDialog({
  domain,
  trigger,
}: {
  domain?: ManagedDomain;
  trigger: React.ReactNode;
}) {
  const formId = useId();
  const { pending, run } = useLifeAction();
  const [open, setOpen] = useState(false);
  const initial: DomainDraft = {
    name: domain?.name ?? "",
    description: domain?.description ?? "",
    color: domain?.color ?? PRESET_COLORS[0],
    icon: domain?.icon ?? "",
  };
  const [draft, setDraft] = useState<DomainDraft>(initial);

  function submit(event: React.FormEvent) {
    event.preventDefault();
    const input = {
      name: draft.name.trim(),
      description: draft.description.trim() || null,
      color: draft.color,
      icon: draft.icon.trim() || null,
    };
    if (!input.name) return;
    run(() => (domain ? updateDomainAction(domain.id, { ...input, expectedVersion: domain.version }) : createDomainAction(input)), {
      success: domain ? "Domain saved" : "Domain added",
      onSuccess: () => setOpen(false),
    });
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (next) setDraft(initial);
      }}
    >
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="font-mono">{domain ? "Edit domain" : "New domain"}</DialogTitle>
          <DialogDescription>Domains are your own way of grouping threads. They carry no scores.</DialogDescription>
        </DialogHeader>
        <form id={formId} onSubmit={submit}>
          <DomainForm formId={formId} draft={draft} onChange={setDraft} />
        </form>
        <DialogFooter>
          <Button variant="outline" type="button" onClick={() => setOpen(false)} disabled={pending}>
            Cancel
          </Button>
          <Button type="submit" form={formId} disabled={pending || !draft.name.trim()}>
            {pending ? "Saving…" : domain ? "Save" : "Add domain"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function DomainRow({
  domain,
  index,
  total,
  onMove,
  moving,
}: {
  domain: ManagedDomain;
  index: number;
  total: number;
  onMove?: (from: number, to: number) => void;
  moving: boolean;
}) {
  const { pending, run } = useLifeAction();
  const threads = domain.counts?.threads ?? 0;
  return (
    <li className={cn("flex flex-col gap-3 rounded-lg border bg-card p-3 sm:flex-row sm:items-center", domain.archived && "opacity-75")}>
      {onMove ? (
        <div className="flex gap-1 sm:flex-col">
          <Button
            variant="ghost"
            size="icon"
            className="h-7 w-7"
            disabled={index === 0 || moving}
            onClick={() => onMove(index, index - 1)}
            aria-label={`Move ${domain.name} up`}
          >
            <ArrowUp className="h-4 w-4" />
          </Button>
          <Button
            variant="ghost"
            size="icon"
            className="h-7 w-7"
            disabled={index === total - 1 || moving}
            onClick={() => onMove(index, index + 1)}
            aria-label={`Move ${domain.name} down`}
          >
            <ArrowDown className="h-4 w-4" />
          </Button>
        </div>
      ) : null}
      <div className="flex min-w-0 flex-1 items-start gap-3">
        <span aria-hidden className="mt-1.5 h-3 w-3 shrink-0 rounded-full" style={{ backgroundColor: domain.color }} />
        <div className="min-w-0">
          <p className="font-medium">
            {domain.icon ? <span aria-hidden className="mr-1.5">{domain.icon}</span> : null}
            {domain.name}
            {domain.archived ? <span className="ml-2 text-xs font-normal text-muted-foreground">Archived</span> : null}
          </p>
          {domain.description ? <p className="text-sm text-muted-foreground">{domain.description}</p> : null}
          <p className="text-xs text-muted-foreground">
            {threads === 0 ? "No threads yet" : `${threads} ${threads === 1 ? "thread" : "threads"}`}
          </p>
        </div>
      </div>
      <div className="flex flex-wrap gap-1">
        <DomainDialog
          domain={domain}
          trigger={
            <Button variant="ghost" size="sm" aria-label={`Edit ${domain.name}`}>
              <Pencil className="mr-1.5 h-3.5 w-3.5" aria-hidden />
              Edit
            </Button>
          }
        />
        <Button
          variant="ghost"
          size="sm"
          disabled={pending}
          onClick={() =>
            run(() => updateDomainAction(domain.id, { archived: !domain.archived, expectedVersion: domain.version }), {
              success: domain.archived ? "Domain restored" : "Domain archived",
            })
          }
        >
          {domain.archived ? (
            <ArchiveRestore className="mr-1.5 h-3.5 w-3.5" aria-hidden />
          ) : (
            <Archive className="mr-1.5 h-3.5 w-3.5" aria-hidden />
          )}
          {domain.archived ? "Restore" : "Archive"}
        </Button>
        <ConfirmDialog
          title={`Delete “${domain.name}”?`}
          description="Threads, outcomes and events stay exactly where they are; they just lose this tag. This cannot be undone. Archiving keeps the tag but hides the domain."
          confirmLabel="Delete domain"
          pending={pending}
          onConfirm={(close) => run(() => deleteDomainAction(domain.id), { success: "Domain deleted", onSuccess: close })}
          trigger={
            <Button variant="ghost" size="sm" className="text-muted-foreground hover:text-destructive" aria-label={`Delete ${domain.name}`}>
              <Trash2 className="mr-1.5 h-3.5 w-3.5" aria-hidden />
              Delete
            </Button>
          }
        />
      </div>
    </li>
  );
}

export function DomainManager({ domains }: { domains: ManagedDomain[] }) {
  const { pending: moving, run } = useLifeAction();
  const active = domains.filter((domain) => !domain.archived);
  const archived = domains.filter((domain) => domain.archived);
  const [order, setOrder] = useState<string[] | null>(null);

  // Show an optimistic order while a move saves; otherwise the server's order.
  const activeOrdered = order
    ? order.map((id) => active.find((domain) => domain.id === id)).filter((domain): domain is ManagedDomain => !!domain)
    : active;
  const showOptimistic = order && activeOrdered.length === active.length;
  const list = showOptimistic ? activeOrdered : active;

  function move(from: number, to: number) {
    const ids = list.map((domain) => domain.id);
    const [moved] = ids.splice(from, 1);
    ids.splice(to, 0, moved);
    setOrder(ids);
    run(() => reorderDomainsAction({ domainIds: [...ids, ...archived.map((domain) => domain.id)] }), {
      // Keep the new order on screen; the refreshed server list arrives in the same order.
      onError: () => setOrder(null),
    });
  }

  const taken = new Set(domains.map((domain) => domain.name.toLowerCase()));
  const suggestions = STARTER_DOMAINS.filter((domain) => !taken.has(domain.name.toLowerCase()));

  return (
    <div className="space-y-10">
      <section aria-labelledby="your-domains">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h2 id="your-domains" className="font-mono text-sm font-semibold uppercase tracking-wide text-muted-foreground">
            Your domains
          </h2>
          <DomainDialog
            trigger={
              <Button size="sm">
                <Plus className="mr-1.5 h-4 w-4" aria-hidden />
                New domain
              </Button>
            }
          />
        </div>
        {list.length ? (
          <ul className="space-y-2">
            {list.map((domain, index) => (
              <DomainRow key={domain.id} domain={domain} index={index} total={list.length} onMove={move} moving={moving} />
            ))}
          </ul>
        ) : (
          <p className="rounded-lg border border-dashed p-6 text-center text-sm text-muted-foreground">
            No domains yet. Add your own, or start from the suggestions below.
          </p>
        )}
      </section>

      {suggestions.length ? (
        <section aria-labelledby="suggested-domains">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 id="suggested-domains" className="font-mono text-sm font-semibold uppercase tracking-wide text-muted-foreground">
                Suggestions
              </h2>
              <p className="mt-1 text-xs text-muted-foreground">Take any that fit. You can rename or remove them later.</p>
            </div>
            {suggestions.length > 1 ? <SeedDomainsButton names={suggestions.map((domain) => domain.name)} label="Add all" size="sm" /> : null}
          </div>
          <ul className="grid gap-2 sm:grid-cols-2">
            {suggestions.map((domain) => (
              <li key={domain.name} className="flex items-center justify-between gap-3 rounded-lg border border-dashed p-3">
                <span className="flex min-w-0 items-center gap-2 text-sm">
                  <span aria-hidden className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ backgroundColor: domain.color }} />
                  <span aria-hidden>{domain.icon}</span>
                  <span className="truncate">{domain.name}</span>
                </span>
                <SeedDomainsButton names={[domain.name]} label="Add" size="sm" variant="ghost" />
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {archived.length ? (
        <section aria-labelledby="archived-domains">
          <h2 id="archived-domains" className="mb-3 font-mono text-sm font-semibold uppercase tracking-wide text-muted-foreground">
            Archived
          </h2>
          <ul className="space-y-2">
            {archived.map((domain, index) => (
              <DomainRow key={domain.id} domain={domain} index={index} total={archived.length} moving={moving} />
            ))}
          </ul>
        </section>
      ) : null}
    </div>
  );
}
