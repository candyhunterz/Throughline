"use client";

import { useId, useTransition } from "react";
import { usePathname, useRouter } from "next/navigation";
import { X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  CONTRIBUTIONS,
  OUTCOME_CATEGORIES,
  OUTCOME_STATUSES,
  OUTCOME_STATUS_LABELS,
} from "@/lib/life/constants";
import { categoryLabel, contributionLabel } from "./outcome-display";
import { Field, NativeSelect } from "./fields";
import { toQueryString, type OutcomeFilterValues } from "./filters";
import type { DomainOption, ThreadOption } from "./types";

export function OutcomeFilters({
  values,
  threads,
  domains,
}: {
  values: OutcomeFilterValues;
  threads: ThreadOption[];
  domains: DomainOption[];
}) {
  const id = useId();
  const router = useRouter();
  const pathname = usePathname();
  const [isPending, startTransition] = useTransition();
  const active = Object.values(values).some(Boolean);

  function set(key: keyof OutcomeFilterValues, value: string) {
    startTransition(() => router.push(`${pathname}${toQueryString({ ...values, [key]: value })}`, { scroll: false }));
  }

  return (
    <section aria-label="Filter outcomes" className="mb-6 rounded-lg border bg-card p-4" aria-busy={isPending}>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Field label="Status" htmlFor={`${id}-status`}>
          <NativeSelect id={`${id}-status`} value={values.status} onChange={(event) => set("status", event.target.value)}>
            <option value="">All but dismissed</option>
            {OUTCOME_STATUSES.map((status) => (
              <option key={status} value={status}>
                {OUTCOME_STATUS_LABELS[status]}
              </option>
            ))}
          </NativeSelect>
        </Field>
        <Field label="Category" htmlFor={`${id}-category`}>
          <NativeSelect id={`${id}-category`} value={values.category} onChange={(event) => set("category", event.target.value)}>
            <option value="">Any category</option>
            {OUTCOME_CATEGORIES.map((category) => (
              <option key={category} value={category}>
                {categoryLabel(category)}
              </option>
            ))}
          </NativeSelect>
        </Field>
        <Field label="Contribution" htmlFor={`${id}-contribution`}>
          <NativeSelect
            id={`${id}-contribution`}
            value={values.contribution}
            onChange={(event) => set("contribution", event.target.value)}
          >
            <option value="">Anyone</option>
            {CONTRIBUTIONS.map((contribution) => (
              <option key={contribution} value={contribution}>
                {contributionLabel(contribution)}
              </option>
            ))}
          </NativeSelect>
        </Field>
        <Field label="Thread" htmlFor={`${id}-thread`}>
          <NativeSelect id={`${id}-thread`} value={values.thread} onChange={(event) => set("thread", event.target.value)}>
            <option value="">Any thread</option>
            {threads.map((thread) => (
              <option key={thread.id} value={thread.id}>
                {thread.title}
              </option>
            ))}
          </NativeSelect>
        </Field>
        <Field label="Domain" htmlFor={`${id}-domain`}>
          <NativeSelect id={`${id}-domain`} value={values.domain} onChange={(event) => set("domain", event.target.value)}>
            <option value="">Any domain</option>
            {domains.map((domain) => (
              <option key={domain.id} value={domain.id}>
                {domain.icon ? `${domain.icon} ` : ""}
                {domain.name}
              </option>
            ))}
          </NativeSelect>
        </Field>
        <Field label="From" htmlFor={`${id}-from`}>
          <Input id={`${id}-from`} type="date" value={values.from} onChange={(event) => set("from", event.target.value)} />
        </Field>
        <Field label="To" htmlFor={`${id}-to`}>
          <Input id={`${id}-to`} type="date" value={values.to} onChange={(event) => set("to", event.target.value)} />
        </Field>
        <div className="flex items-end">
          {active ? (
            <Button
              type="button"
              variant="ghost"
              onClick={() => startTransition(() => router.push(pathname, { scroll: false }))}
              disabled={isPending}
            >
              <X /> Clear filters
            </Button>
          ) : null}
        </div>
      </div>
    </section>
  );
}
