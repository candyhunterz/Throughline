"use client";

import { useEffect, useId, useState, useTransition } from "react";
import { Plus, X } from "lucide-react";
import { toast } from "sonner";
import { friendlyError } from "@/components/life/friendly-error";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { createOutcomeAction, updateOutcomeAction } from "@/actions/life";
import {
  CONTRIBUTIONS,
  EVIDENCE_KINDS,
  EVIDENCE_KIND_LABELS,
  IMPACT_KINDS,
  OUTCOME_CATEGORIES,
} from "@/lib/life/constants";
import { categoryLabel, contributionLabel, impactKindLabel } from "./outcome-display";
import { fromDateInputValue, toDateInputValue } from "@/components/life/format";
import { Field, isHttpUrl, MultiCheckList, NativeSelect, PrecisionSelect, VisibilitySelect } from "./fields";
import type { DomainOption, OutcomeItem, ThreadOption } from "./types";

type EvidenceRow = { kind: string; title: string; url: string };

export type PossibleDuplicate = { id: string; title: string; occurredAt: string; status: string };

export type OutcomeFormResult =
  | { kind: "created"; outcome: OutcomeItem; possibleDuplicates: PossibleDuplicate[]; deduplicated: boolean }
  | { kind: "updated"; outcome: OutcomeItem | null };

export function OutcomeForm({
  initial,
  threads,
  domains,
  timeZone,
  onDone,
  onCancel,
  onDirtyChange,
  defaultThreadIds,
}: {
  initial?: OutcomeItem;
  threads: ThreadOption[];
  domains: DomainOption[];
  timeZone: string;
  onDone: (result: OutcomeFormResult) => void;
  onCancel?: () => void;
  /** Told whether the person has written something that is not saved yet. */
  onDirtyChange?: (dirty: boolean) => void;
  /** Threads ticked from the start when recording a new outcome (for example from a thread page). */
  defaultThreadIds?: string[];
}) {
  const id = useId();
  const editing = Boolean(initial);
  const [isPending, startTransition] = useTransition();
  const [title, setTitle] = useState(initial?.title ?? "");
  const [date, setDate] = useState(() => toDateInputValue(initial?.occurredAt ?? new Date(), timeZone));
  const [endDate, setEndDate] = useState(() => toDateInputValue(initial?.occurredEndAt, timeZone));
  const [precision, setPrecision] = useState(initial?.datePrecision ?? "day");
  const [category, setCategory] = useState(initial?.category ?? "personal_milestone");
  const [description, setDescription] = useState(initial?.description ?? "");
  const [significance, setSignificance] = useState(initial?.significance ?? "");
  const [reflection, setReflection] = useState(initial?.reflection ?? "");
  const [status, setStatus] = useState<"confirmed" | "planned">("confirmed");
  const [contribution, setContribution] = useState(initial?.contribution ?? "human");
  const [impactKind, setImpactKind] = useState(initial?.impact?.kind ?? "");
  const [impactValue, setImpactValue] = useState(
    initial?.impact?.value !== null && initial?.impact?.value !== undefined ? String(initial.impact.value) : "",
  );
  const [impactUnit, setImpactUnit] = useState(initial?.impact?.unit ?? "");
  const [impactIsEstimate, setImpactIsEstimate] = useState(initial?.impact?.isEstimate ?? false);
  const [impactIsProjected, setImpactIsProjected] = useState(initial?.impact?.isProjected ?? false);
  const [threadIds, setThreadIds] = useState<string[]>(initial?.threadIds ?? defaultThreadIds ?? []);
  const [domainIds, setDomainIds] = useState<string[]>(initial?.domainIds ?? []);
  const [visibility, setVisibility] = useState(initial?.visibility ?? "standard");
  const [evidence, setEvidence] = useState<EvidenceRow[]>([]);

  // Only the person's own words count as unsaved writing; picking options does not.
  const dirty = initial
    ? title !== initial.title ||
      description !== (initial.description ?? "") ||
      significance !== (initial.significance ?? "") ||
      reflection !== (initial.reflection ?? "")
    : Boolean(
        title.trim() ||
          description.trim() ||
          significance.trim() ||
          reflection.trim() ||
          evidence.some((row) => row.url.trim() || row.title.trim()),
      );
  useEffect(() => {
    onDirtyChange?.(dirty);
  }, [dirty, onDirtyChange]);

  function submit(event: React.FormEvent) {
    event.preventDefault();
    const occurredAt = fromDateInputValue(date, timeZone);
    if (!title.trim()) return toast.error("Give the outcome a short title");
    if (!occurredAt) return toast.error("Choose when it happened, roughly is fine");
    const occurredEndAt = endDate ? fromDateInputValue(endDate, timeZone) : null;
    if (occurredEndAt && occurredEndAt < occurredAt) return toast.error("The end date comes before the start date");
    const value = impactValue.trim() === "" ? null : Number(impactValue);
    if (value !== null && !Number.isFinite(value)) return toast.error("The impact figure needs to be a number");
    const evidenceRows = evidence.filter((row) => row.url.trim() || row.title.trim());
    if (evidenceRows.some((row) => row.url.trim() && !isHttpUrl(row.url.trim()))) {
      return toast.error("Evidence links need to start with http:// or https://");
    }

    const fields = {
      title: title.trim(),
      description,
      category,
      occurredAt,
      occurredEndAt,
      datePrecision: precision,
      significance,
      reflection,
      contribution,
      impactKind: impactKind || null,
      impactValue: value,
      impactUnit,
      impactIsEstimate,
      impactIsProjected,
      threadIds,
      domainIds,
      visibility,
    };

    startTransition(async () => {
      if (initial) {
        const result = await updateOutcomeAction(initial.id, { ...fields, expectedVersion: initial.version });
        if (!result.ok) return void toast.error(friendlyError(result.error));
        toast.success("Outcome updated");
        onDone({ kind: "updated", outcome: result.data as OutcomeItem | null });
        return;
      }
      const result = await createOutcomeAction({
        ...fields,
        status,
        evidence: evidenceRows.map((row) => ({
          kind: row.kind,
          title: row.title.trim() || undefined,
          url: row.url.trim() || undefined,
        })),
      });
      if (!result.ok) return void toast.error(friendlyError(result.error));
      toast.success(status === "planned" ? "Plan saved" : "Outcome saved");
      onDone({
        kind: "created",
        outcome: result.data.outcome as unknown as OutcomeItem,
        possibleDuplicates: result.data.possibleDuplicates as unknown as PossibleDuplicate[],
        deduplicated: result.data.deduplicated,
      });
    });
  }

  return (
    <form onSubmit={submit} className="space-y-5">
      <Field label="What happened?" htmlFor={`${id}-title`}>
        <Input
          id={`${id}-title`}
          value={title}
          onChange={(event) => setTitle(event.target.value)}
          placeholder="e.g. Finished the first draft of the garden zine"
          maxLength={200}
          required
        />
      </Field>

      {!editing ? (
        <fieldset className="space-y-1.5">
          <legend className="text-sm font-medium leading-none">Is this something that happened, or a plan?</legend>
          <div className="flex flex-wrap gap-2 pt-1">
            {(["confirmed", "planned"] as const).map((value) => (
              <label
                key={value}
                className="flex cursor-pointer items-center gap-2 rounded-md border px-3 py-1.5 text-sm has-[:checked]:border-primary has-[:checked]:bg-primary/5 has-[:focus-visible]:ring-[3px] has-[:focus-visible]:ring-ring/50"
              >
                <input
                  type="radio"
                  name={`${id}-status`}
                  value={value}
                  checked={status === value}
                  onChange={() => setStatus(value)}
                  className="accent-[var(--primary)]"
                />
                {value === "confirmed" ? "It happened" : "It's a plan"}
              </label>
            ))}
          </div>
        </fieldset>
      ) : null}

      <div className="grid gap-4 sm:grid-cols-3">
        <Field label={status === "planned" && !editing ? "Expected date" : "Date"} htmlFor={`${id}-date`}>
          <Input id={`${id}-date`} type="date" value={date} onChange={(event) => setDate(event.target.value)} required />
        </Field>
        <Field label="End date (optional)" htmlFor={`${id}-end`}>
          <Input id={`${id}-end`} type="date" value={endDate} onChange={(event) => setEndDate(event.target.value)} />
        </Field>
        <Field label="How precise?" htmlFor={`${id}-precision`} hint="For a month or year, any day in it works.">
          <PrecisionSelect id={`${id}-precision`} value={precision} onChange={setPrecision} />
        </Field>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Category" htmlFor={`${id}-category`}>
          <NativeSelect id={`${id}-category`} value={category} onChange={(event) => setCategory(event.target.value)}>
            {OUTCOME_CATEGORIES.map((value) => (
              <option key={value} value={value}>
                {categoryLabel(value)}
              </option>
            ))}
          </NativeSelect>
        </Field>
        <Field label="Who did the work?" htmlFor={`${id}-contribution`}>
          <NativeSelect id={`${id}-contribution`} value={contribution} onChange={(event) => setContribution(event.target.value)}>
            {CONTRIBUTIONS.map((value) => (
              <option key={value} value={value}>
                {contributionLabel(value)}
              </option>
            ))}
          </NativeSelect>
        </Field>
      </div>

      <Field label="Description (optional)" htmlFor={`${id}-description`} hint="Markdown is fine.">
        <Textarea
          id={`${id}-description`}
          value={description}
          onChange={(event) => setDescription(event.target.value)}
          rows={3}
          maxLength={4000}
        />
      </Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Why it matters (optional)" htmlFor={`${id}-significance`}>
          <Textarea
            id={`${id}-significance`}
            value={significance}
            onChange={(event) => setSignificance(event.target.value)}
            rows={2}
            maxLength={2000}
            placeholder="e.g. First thing I've made that friends asked to keep"
          />
        </Field>
        <Field label="Reflection (optional)" htmlFor={`${id}-reflection`}>
          <Textarea
            id={`${id}-reflection`}
            value={reflection}
            onChange={(event) => setReflection(event.target.value)}
            rows={2}
            maxLength={4000}
          />
        </Field>
      </div>

      <fieldset className="space-y-3 rounded-md border p-3">
        <legend className="px-1 text-sm font-medium">Impact (optional)</legend>
        <div className="grid gap-3 sm:grid-cols-3">
          <Field label="Kind" htmlFor={`${id}-impact-kind`}>
            <NativeSelect id={`${id}-impact-kind`} value={impactKind} onChange={(event) => setImpactKind(event.target.value)}>
              <option value="">None</option>
              {IMPACT_KINDS.map((value) => (
                <option key={value} value={value}>
                  {impactKindLabel(value)}
                </option>
              ))}
            </NativeSelect>
          </Field>
          <Field label="Figure" htmlFor={`${id}-impact-value`}>
            <Input
              id={`${id}-impact-value`}
              inputMode="decimal"
              value={impactValue}
              onChange={(event) => setImpactValue(event.target.value)}
              placeholder="e.g. 3"
            />
          </Field>
          <Field label="Unit" htmlFor={`${id}-impact-unit`}>
            <Input
              id={`${id}-impact-unit`}
              value={impactUnit}
              onChange={(event) => setImpactUnit(event.target.value)}
              placeholder="e.g. hours a week"
              maxLength={40}
            />
          </Field>
        </div>
        <div className="flex flex-wrap gap-x-6 gap-y-2">
          <div className="flex items-center gap-2">
            <Checkbox id={`${id}-estimate`} checked={impactIsEstimate} onCheckedChange={(value) => setImpactIsEstimate(value === true)} />
            <Label htmlFor={`${id}-estimate`} className="font-normal">
              This figure is an estimate
            </Label>
          </div>
          <div className="flex items-center gap-2">
            <Checkbox id={`${id}-projected`} checked={impactIsProjected} onCheckedChange={(value) => setImpactIsProjected(value === true)} />
            <Label htmlFor={`${id}-projected`} className="font-normal">
              Projected, not yet real
            </Label>
          </div>
        </div>
      </fieldset>

      <div className="grid gap-4 sm:grid-cols-2">
        <MultiCheckList
          legend="Threads"
          options={threads.map((thread) => ({ id: thread.id, label: thread.title }))}
          selected={threadIds}
          onChange={setThreadIds}
          emptyText="No threads yet. You can link this later."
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

      {!editing ? (
        <fieldset className="space-y-2">
          <legend className="text-sm font-medium leading-none">Evidence (optional)</legend>
          <p className="text-xs text-muted-foreground">A link, a document or a photo that shows it happened.</p>
          {evidence.map((row, index) => (
            <div key={index} className="grid gap-2 sm:grid-cols-[9rem_1fr_1.3fr_auto]">
              <NativeSelect
                aria-label={`Evidence ${index + 1} kind`}
                value={row.kind}
                onChange={(event) => setEvidence(evidence.map((item, i) => (i === index ? { ...item, kind: event.target.value } : item)))}
              >
                {EVIDENCE_KINDS.filter((kind) => kind !== "user_confirmation").map((kind) => (
                  <option key={kind} value={kind}>
                    {EVIDENCE_KIND_LABELS[kind]}
                  </option>
                ))}
              </NativeSelect>
              <Input
                aria-label={`Evidence ${index + 1} title`}
                placeholder="Title"
                value={row.title}
                maxLength={200}
                onChange={(event) => setEvidence(evidence.map((item, i) => (i === index ? { ...item, title: event.target.value } : item)))}
              />
              <Input
                aria-label={`Evidence ${index + 1} link`}
                type="url"
                placeholder="https://example.com/…"
                value={row.url}
                maxLength={2000}
                onChange={(event) => setEvidence(evidence.map((item, i) => (i === index ? { ...item, url: event.target.value } : item)))}
              />
              <Button
                type="button"
                variant="ghost"
                size="icon"
                aria-label={`Remove evidence ${index + 1}`}
                onClick={() => setEvidence(evidence.filter((_, i) => i !== index))}
              >
                <X />
              </Button>
            </div>
          ))}
          <Button type="button" variant="outline" size="sm" onClick={() => setEvidence([...evidence, { kind: "url", title: "", url: "" }])}>
            <Plus /> Add evidence
          </Button>
        </fieldset>
      ) : null}

      <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        {onCancel ? (
          <Button type="button" variant="outline" onClick={onCancel} disabled={isPending}>
            Cancel
          </Button>
        ) : null}
        <Button type="submit" disabled={isPending}>
          {isPending ? "Saving…" : editing ? "Save changes" : "Save"}
        </Button>
      </div>
    </form>
  );
}
