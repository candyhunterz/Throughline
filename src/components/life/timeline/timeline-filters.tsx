"use client";

import { useId, useTransition } from "react";
import { usePathname, useRouter } from "next/navigation";
import { X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { EVENT_TYPES, EVENT_TYPE_LABELS } from "@/lib/life/constants";
import { Field, NativeSelect } from "@/components/life/outcomes/fields";
import { TIMELINE_KIND_OPTIONS, toQueryString, type TimelineFilterValues } from "@/components/life/outcomes/filters";
import type { DomainOption, ThreadOption } from "@/components/life/outcomes/types";

export function TimelineFilters({
  values,
  years,
  threads,
  domains,
}: {
  values: TimelineFilterValues;
  years: number[];
  threads: ThreadOption[];
  domains: DomainOption[];
}) {
  const id = useId();
  const router = useRouter();
  const pathname = usePathname();
  const [isPending, startTransition] = useTransition();
  const active = Boolean(values.year || values.domain || values.thread || values.kind || values.eventType);

  function go(next: TimelineFilterValues) {
    const query = toQueryString({
      year: next.year,
      domain: next.domain,
      thread: next.thread,
      kind: next.kind,
      eventType: next.eventType,
      plans: next.plans ? "1" : "",
    });
    startTransition(() => router.push(`${pathname}${query}`, { scroll: false }));
  }

  return (
    <section aria-label="Filter the timeline" className="mb-6 rounded-lg border bg-card p-4" aria-busy={isPending}>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        <Field label="Year" htmlFor={`${id}-year`}>
          <NativeSelect id={`${id}-year`} value={values.year} onChange={(event) => go({ ...values, year: event.target.value })}>
            <option value="">All years</option>
            {years.map((year) => (
              <option key={year} value={String(year)}>
                {year}
              </option>
            ))}
          </NativeSelect>
        </Field>
        <Field label="Kind" htmlFor={`${id}-kind`}>
          <NativeSelect
            id={`${id}-kind`}
            value={values.kind}
            onChange={(event) => go({ ...values, kind: event.target.value, eventType: event.target.value === "event" || !event.target.value ? values.eventType : "" })}
          >
            <option value="">Everything</option>
            {TIMELINE_KIND_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </NativeSelect>
        </Field>
        <Field label="Event type" htmlFor={`${id}-event-type`}>
          <NativeSelect
            id={`${id}-event-type`}
            value={values.eventType}
            disabled={Boolean(values.kind) && values.kind !== "event"}
            onChange={(event) => go({ ...values, eventType: event.target.value })}
          >
            <option value="">Any type</option>
            {EVENT_TYPES.map((type) => (
              <option key={type} value={type}>
                {EVENT_TYPE_LABELS[type]}
              </option>
            ))}
          </NativeSelect>
        </Field>
        <Field label="Domain" htmlFor={`${id}-domain`}>
          <NativeSelect id={`${id}-domain`} value={values.domain} onChange={(event) => go({ ...values, domain: event.target.value })}>
            <option value="">Any domain</option>
            {domains.map((domain) => (
              <option key={domain.id} value={domain.id}>
                {domain.icon ? `${domain.icon} ` : ""}
                {domain.name}
              </option>
            ))}
          </NativeSelect>
        </Field>
        <Field label="Thread" htmlFor={`${id}-thread`}>
          <NativeSelect id={`${id}-thread`} value={values.thread} onChange={(event) => go({ ...values, thread: event.target.value })}>
            <option value="">Any thread</option>
            {threads.map((thread) => (
              <option key={thread.id} value={thread.id}>
                {thread.title}
              </option>
            ))}
          </NativeSelect>
        </Field>
      </div>
      <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Switch id={`${id}-plans`} checked={values.plans} onCheckedChange={(checked) => go({ ...values, plans: checked })} />
          <Label htmlFor={`${id}-plans`} className="font-normal">
            Include plans and hopes
          </Label>
        </div>
        {active ? (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => go({ year: "", domain: "", thread: "", kind: "", eventType: "", plans: values.plans })}
            disabled={isPending}
          >
            <X /> Clear filters
          </Button>
        ) : null}
      </div>
    </section>
  );
}
