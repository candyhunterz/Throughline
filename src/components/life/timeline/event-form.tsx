"use client";

import { useEffect, useId, useState, useTransition } from "react";
import { toast } from "sonner";
import { friendlyError } from "@/components/life/friendly-error";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { createEventAction, updateEventAction } from "@/actions/life";
import { EVENT_TYPES, EVENT_TYPE_LABELS } from "@/lib/life/constants";
import { fromDateInputValue, toDateInputValue } from "@/components/life/format";
import {
  Field,
  isHttpUrl,
  LinkRowsEditor,
  MultiCheckList,
  NativeSelect,
  PrecisionSelect,
  VisibilitySelect,
  type LinkRow,
} from "@/components/life/outcomes/fields";
import type { DomainOption, EventItem, ThreadOption } from "@/components/life/outcomes/types";

export function EventForm({
  initial,
  threads,
  domains,
  timeZone,
  onDone,
  onCancel,
  onDirtyChange,
  defaultThreadIds,
}: {
  initial?: EventItem;
  threads: ThreadOption[];
  domains: DomainOption[];
  timeZone: string;
  onDone: (event: EventItem | null) => void;
  onCancel?: () => void;
  /** Told whether the person has written something that is not saved yet. */
  onDirtyChange?: (dirty: boolean) => void;
  /** Threads ticked from the start when adding a new event (for example from a thread page). */
  defaultThreadIds?: string[];
}) {
  const id = useId();
  const [isPending, startTransition] = useTransition();
  const [title, setTitle] = useState(initial?.title ?? "");
  const [eventType, setEventType] = useState(initial?.eventType ?? "memory");
  const [timeframe, setTimeframe] = useState<"historical" | "planned">(
    initial?.timeframe === "planned" ? "planned" : "historical",
  );
  const [startDate, setStartDate] = useState(() => toDateInputValue(initial?.startDate ?? new Date(), timeZone));
  const [endDate, setEndDate] = useState(() => toDateInputValue(initial?.endDate, timeZone));
  const [precision, setPrecision] = useState(initial?.datePrecision ?? "day");
  const [location, setLocation] = useState(initial?.location ?? "");
  const [people, setPeople] = useState((initial?.people ?? []).join(", "));
  const [description, setDescription] = useState(initial?.description ?? "");
  const [reflection, setReflection] = useState(initial?.reflection ?? "");
  const [mediaLinks, setMediaLinks] = useState<LinkRow[]>(initial?.mediaLinks ?? []);
  const [threadIds, setThreadIds] = useState<string[]>(initial?.threadIds ?? defaultThreadIds ?? []);
  const [domainIds, setDomainIds] = useState<string[]>(initial?.domainIds ?? []);
  const [visibility, setVisibility] = useState(initial?.visibility ?? "standard");

  const dirty = initial
    ? title !== initial.title || description !== (initial.description ?? "") || reflection !== (initial.reflection ?? "")
    : Boolean(title.trim() || description.trim() || reflection.trim() || location.trim() || people.trim());
  useEffect(() => {
    onDirtyChange?.(dirty);
  }, [dirty, onDirtyChange]);

  function submit(event: React.FormEvent) {
    event.preventDefault();
    const start = fromDateInputValue(startDate, timeZone);
    if (!title.trim()) return toast.error("Give the event a short title");
    if (!start) return toast.error("Choose a date, roughly is fine");
    const end = endDate ? fromDateInputValue(endDate, timeZone) : null;
    if (end && end < start) return toast.error("The end date comes before the start date");
    const links = mediaLinks
      .map((row) => ({ label: row.label.trim(), url: row.url.trim() }))
      .filter((row) => row.url || row.label);
    if (links.some((row) => !isHttpUrl(row.url))) return toast.error("Each link needs an address starting with http:// or https://");

    const payload = {
      title: title.trim(),
      eventType,
      timeframe,
      startDate: start,
      endDate: end,
      datePrecision: precision,
      location,
      people: people
        .split(",")
        .map((name) => name.trim())
        .filter(Boolean)
        .slice(0, 30),
      description,
      reflection,
      mediaLinks: links.map((row) => ({ label: row.label || row.url, url: row.url })),
      threadIds,
      domainIds,
      visibility,
    };

    startTransition(async () => {
      if (initial) {
        const result = await updateEventAction(initial.id, { ...payload, expectedVersion: initial.version });
        if (!result.ok) return void toast.error(friendlyError(result.error));
        toast.success("Event updated");
        onDone(result.data as unknown as EventItem | null);
        return;
      }
      const result = await createEventAction(payload);
      if (!result.ok) return void toast.error(friendlyError(result.error));
      toast.success(timeframe === "planned" ? "Added to your plans" : "Added to your timeline");
      onDone(result.data as unknown as EventItem);
    });
  }

  return (
    <form onSubmit={submit} className="space-y-5">
      <Field label="What happened, or what do you hope for?" htmlFor={`${id}-title`}>
        <Input
          id={`${id}-title`}
          value={title}
          onChange={(event) => setTitle(event.target.value)}
          placeholder="e.g. Moved to the house by the river"
          maxLength={200}
          required
        />
      </Field>

      <fieldset className="space-y-1.5">
        <legend className="text-sm font-medium leading-none">Is this part of your history, or a hope for later?</legend>
        <div className="flex flex-wrap gap-2 pt-1">
          {(["historical", "planned"] as const).map((value) => (
            <label
              key={value}
              className="flex cursor-pointer items-center gap-2 rounded-md border px-3 py-1.5 text-sm has-[:checked]:border-primary has-[:checked]:bg-primary/5 has-[:focus-visible]:ring-[3px] has-[:focus-visible]:ring-ring/50"
            >
              <input
                type="radio"
                name={`${id}-timeframe`}
                value={value}
                checked={timeframe === value}
                onChange={() => setTimeframe(value)}
                className="accent-[var(--primary)]"
              />
              {value === "historical" ? "It happened" : "A planned aspiration"}
            </label>
          ))}
        </div>
      </fieldset>

      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Type" htmlFor={`${id}-type`}>
          <NativeSelect id={`${id}-type`} value={eventType} onChange={(event) => setEventType(event.target.value)}>
            {EVENT_TYPES.map((value) => (
              <option key={value} value={value}>
                {EVENT_TYPE_LABELS[value]}
              </option>
            ))}
          </NativeSelect>
        </Field>
        <Field label="How precise is the date?" htmlFor={`${id}-precision`} hint="Approximate is welcome for older memories.">
          <PrecisionSelect id={`${id}-precision`} value={precision} onChange={setPrecision} />
        </Field>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Start date" htmlFor={`${id}-start`}>
          <Input id={`${id}-start`} type="date" value={startDate} onChange={(event) => setStartDate(event.target.value)} required />
        </Field>
        <Field label="End date (optional)" htmlFor={`${id}-end`}>
          <Input id={`${id}-end`} type="date" value={endDate} onChange={(event) => setEndDate(event.target.value)} />
        </Field>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Where (optional)" htmlFor={`${id}-location`}>
          <Input
            id={`${id}-location`}
            value={location}
            onChange={(event) => setLocation(event.target.value)}
            placeholder="e.g. Lakeside cabin"
            maxLength={200}
          />
        </Field>
        <Field label="With whom (optional)" htmlFor={`${id}-people`} hint="Separate names with commas.">
          <Input
            id={`${id}-people`}
            value={people}
            onChange={(event) => setPeople(event.target.value)}
            placeholder="e.g. Sam, Riley"
          />
        </Field>
      </div>

      <Field label="Description (optional)" htmlFor={`${id}-description`}>
        <Textarea
          id={`${id}-description`}
          value={description}
          onChange={(event) => setDescription(event.target.value)}
          rows={3}
          maxLength={4000}
        />
      </Field>
      <Field label="Reflection (optional)" htmlFor={`${id}-reflection`} hint="What it meant, in your own words. Markdown is fine.">
        <Textarea
          id={`${id}-reflection`}
          value={reflection}
          onChange={(event) => setReflection(event.target.value)}
          rows={3}
          maxLength={4000}
        />
      </Field>

      <LinkRowsEditor legend="Photos and links" rows={mediaLinks} onChange={setMediaLinks} labelPlaceholder="e.g. Photo album" />

      <div className="grid gap-4 sm:grid-cols-2">
        <MultiCheckList
          legend="Threads"
          options={threads.map((thread) => ({ id: thread.id, label: thread.title }))}
          selected={threadIds}
          onChange={setThreadIds}
          emptyText="No threads yet."
        />
        <MultiCheckList
          legend="Domains"
          options={domains.map((domain) => ({ id: domain.id, label: `${domain.icon ? `${domain.icon} ` : ""}${domain.name}` }))}
          selected={domainIds}
          onChange={setDomainIds}
          emptyText="No domains yet."
        />
      </div>

      <Field label="Who can see this?" htmlFor={`${id}-visibility`}>
        <VisibilitySelect id={`${id}-visibility`} value={visibility} onChange={setVisibility} />
      </Field>

      <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        {onCancel ? (
          <Button type="button" variant="outline" onClick={onCancel} disabled={isPending}>
            Cancel
          </Button>
        ) : null}
        <Button type="submit" disabled={isPending}>
          {isPending ? "Saving…" : initial ? "Save changes" : "Add event"}
        </Button>
      </div>
    </form>
  );
}
