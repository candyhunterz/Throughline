"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Check, Image as ImageIcon, MapPin, Pencil, Trash2, Users, X } from "lucide-react";
import { toast } from "sonner";
import { friendlyError } from "@/components/life/friendly-error";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Separator } from "@/components/ui/separator";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { deleteEventAction, resolvePendingAction } from "@/actions/life";
import { getEventAction } from "@/actions/life-ui-b";
import { eventTypeLabel } from "./event-type";
import { SourceBadge, VisibilityBadge } from "@/components/life/badges";
import { ExternalLink, SafeMarkdown } from "@/components/life/safe-markdown";
import { formatDateRange } from "@/components/life/format";
import { normalizeLinks, type DomainOption, type EventItem, type ThreadOption } from "@/components/life/outcomes/types";
import { useDiscardGuard, useReturnFocus } from "@/components/life/writing-guard";
import { EventForm } from "./event-form";

export function toEventItem(value: unknown): EventItem {
  const event = value as EventItem;
  return { ...event, mediaLinks: normalizeLinks((value as { mediaLinks?: unknown }).mediaLinks) };
}

type Props = {
  event: EventItem | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onChange: (id: string, event: EventItem | null) => void;
  threads: ThreadOption[];
  domains: DomainOption[];
  timeZone: string;
};

export function EventDetailSheet({ event, open, onOpenChange, onChange, threads, domains, timeZone }: Props) {
  const router = useRouter();
  const [editingId, setEditingId] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [isPending, startTransition] = useTransition();
  const editing = event !== null && editingId === event.id;
  const [dirty, setDirty] = useState(false);
  const guard = useDiscardGuard(editing && dirty);
  const returnFocus = useReturnFocus();
  const deleteFocus = useReturnFocus();

  function stopEditing() {
    setEditingId(null);
    setDirty(false);
  }
  const threadById = new Map(threads.map((thread) => [thread.id, thread]));
  const domainById = new Map(domains.map((domain) => [domain.id, domain]));

  async function refresh(id: string) {
    const fresh = await getEventAction(id);
    if (fresh.ok) onChange(id, toEventItem(fresh.data));
    router.refresh();
  }

  function resolve(id: string, action: "confirm" | "dismiss") {
    startTransition(async () => {
      const result = await resolvePendingAction({ entityType: "event", id, action });
      if (!result.ok) return void toast.error(friendlyError(result.error));
      toast.success(action === "confirm" ? "Kept on your timeline" : "Dismissed");
      if (action === "dismiss") {
        onChange(id, null);
        onOpenChange(false);
        router.refresh();
      } else await refresh(id);
    });
  }

  function remove(id: string) {
    startTransition(async () => {
      const result = await deleteEventAction(id);
      if (!result.ok) return void toast.error(friendlyError(result.error));
      toast.success("Event deleted");
      setConfirmDelete(false);
      onChange(id, null);
      onOpenChange(false);
      router.refresh();
    });
  }

  return (
    <Sheet
      open={open}
      onOpenChange={(next) => {
        if (next) return onOpenChange(true);
        guard.requestClose(() => {
          stopEditing();
          onOpenChange(false);
        });
      }}
    >
      <SheetContent className="w-full overflow-y-auto sm:max-w-xl" {...returnFocus}>
        {guard.dialog}
        {!event ? (
          <SheetHeader>
            <SheetTitle>Life event</SheetTitle>
            <SheetDescription>Loading…</SheetDescription>
          </SheetHeader>
        ) : (
          <>
            <SheetHeader className="pr-10">
              <SheetTitle className="font-mono text-lg leading-snug [overflow-wrap:anywhere]">{editing ? "Edit event" : event.title}</SheetTitle>
              <SheetDescription>
                {editing
                  ? "Dates can stay approximate."
                  : `${eventTypeLabel(event.eventType)} · ${formatDateRange(event.startDate, event.endDate, timeZone, event.datePrecision)}`}
              </SheetDescription>
            </SheetHeader>
            <div className="px-4 pb-8">
              {editing ? (
                <EventForm
                  initial={event}
                  threads={threads}
                  domains={domains}
                  timeZone={timeZone}
                  onDirtyChange={setDirty}
                  onCancel={() => guard.requestClose(stopEditing)}
                  onDone={async () => {
                    stopEditing();
                    await refresh(event.id);
                  }}
                />
              ) : (
                <div className="space-y-6">
                  <div className="flex flex-wrap items-center gap-1.5">
                    {event.timeframe === "planned" ? (
                      <Badge variant="outline" className="border-dashed text-xs font-normal">
                        Planned aspiration
                      </Badge>
                    ) : (
                      <Badge variant="outline" className="text-xs font-normal">
                        Part of your history
                      </Badge>
                    )}
                    <SourceBadge source={event.source} />
                    <VisibilityBadge visibility={event.visibility} />
                  </div>

                  {event.confirmation === "proposed" ? (
                    <section aria-label="Your decision" className="space-y-3 rounded-md border border-amber-500/40 bg-amber-500/5 p-4">
                      <p className="text-sm">{event.source.label ?? "An agent"} suggested this event. Keep it on your timeline?</p>
                      <div className="flex flex-wrap gap-2">
                        <Button size="sm" onClick={() => resolve(event.id, "confirm")} disabled={isPending}>
                          <Check /> Keep it
                        </Button>
                        <Button size="sm" variant="ghost" onClick={() => resolve(event.id, "dismiss")} disabled={isPending}>
                          <X /> Dismiss
                        </Button>
                      </div>
                    </section>
                  ) : null}

                  <dl className="space-y-2 text-sm">
                    {event.location ? (
                      <div className="flex items-start gap-2">
                        <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" aria-hidden />
                        <dt className="sr-only">Where</dt>
                        <dd>{event.location}</dd>
                      </div>
                    ) : null}
                    {event.people.length ? (
                      <div className="flex items-start gap-2">
                        <Users className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" aria-hidden />
                        <dt className="sr-only">With</dt>
                        <dd>{event.people.join(", ")}</dd>
                      </div>
                    ) : null}
                  </dl>

                  {event.description ? (
                    <section className="space-y-1">
                      <h3 className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Description</h3>
                      <SafeMarkdown>{event.description}</SafeMarkdown>
                    </section>
                  ) : null}
                  {event.reflection ? (
                    <section className="space-y-1">
                      <h3 className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Reflection</h3>
                      <SafeMarkdown>{event.reflection}</SafeMarkdown>
                    </section>
                  ) : null}

                  {event.mediaLinks.length ? (
                    <section className="space-y-1">
                      <h3 className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Photos and links</h3>
                      <ul className="space-y-1 text-sm">
                        {event.mediaLinks.map((link, index) => (
                          <li key={`${link.url}-${index}`} className="flex items-center gap-2">
                            <ImageIcon className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden />
                            <ExternalLink href={link.url} className="[overflow-wrap:anywhere]">
                              {link.label}
                            </ExternalLink>
                          </li>
                        ))}
                      </ul>
                    </section>
                  ) : null}

                  {event.threadIds.length || event.domainIds.length ? (
                    <div className="flex flex-wrap gap-2 text-sm">
                      {event.threadIds.map((threadId) => (
                        <Link key={threadId} href={`/threads/${threadId}`} className="text-primary underline-offset-2 hover:underline">
                          {threadById.get(threadId)?.title ?? "A thread"}
                        </Link>
                      ))}
                      {event.domainIds.map((domainId) => {
                        const domain = domainById.get(domainId);
                        return (
                          <Badge key={domainId} variant="outline" className="gap-1 text-xs font-normal">
                            <span className="h-2 w-2 rounded-full" style={{ backgroundColor: domain?.color }} aria-hidden />
                            {domain?.name ?? "A domain"}
                          </Badge>
                        );
                      })}
                    </div>
                  ) : null}

                  <Separator />

                  <div className="flex flex-wrap gap-2">
                    <Button variant="outline" size="sm" onClick={() => setEditingId(event.id)} disabled={isPending}>
                      <Pencil /> Edit
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      className="text-destructive hover:text-destructive"
                      onClick={() => setConfirmDelete(true)}
                    >
                      <Trash2 /> Delete
                    </Button>
                  </div>

                  <Dialog open={confirmDelete} onOpenChange={setConfirmDelete}>
                    <DialogContent {...deleteFocus}>
                      <DialogHeader>
                        <DialogTitle>Delete this event?</DialogTitle>
                        <DialogDescription>
                          “{event.title}” and its history will be removed from your timeline for good.
                        </DialogDescription>
                      </DialogHeader>
                      <DialogFooter>
                        <Button variant="outline" onClick={() => setConfirmDelete(false)} disabled={isPending}>
                          Keep it
                        </Button>
                        <Button variant="destructive" onClick={() => remove(event.id)} disabled={isPending}>
                          {isPending ? "Deleting…" : "Delete"}
                        </Button>
                      </DialogFooter>
                    </DialogContent>
                  </Dialog>
                </div>
              )}
            </div>
          </>
        )}
      </SheetContent>
    </Sheet>
  );
}
