"use client";

import { useId, useRef, useState } from "react";
import Link from "next/link";
import { BookMarked, Link2, Plus, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ExternalLink } from "@/components/life/safe-markdown";
import { fromDateInputValue, toDateInputValue } from "@/components/life/format";
import {
  THREAD_TYPES,
  THREAD_TYPE_LABELS,
  VISIBILITIES,
  type Visibility,
} from "@/lib/life/constants";
import type { DomainLike } from "../domain-chip";
import { DomainToggles } from "../domain-toggles";
import { VISIBILITY_HELP } from "../labels";
import type { CurriculumOption } from "../create-thread-dialog";
import { useThreadEditor } from "./thread-editor";

const NONE = "none";

export function TypeControl({ type }: { type: string }) {
  const id = useId();
  const { save, pending } = useThreadEditor();
  return (
    <div className="space-y-1.5">
      <Label htmlFor={id}>Kind of thread</Label>
      <Select value={type} onValueChange={(value) => value !== type && save({ type: value })} disabled={pending}>
        <SelectTrigger id={id} className="w-full">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {THREAD_TYPES.map((value) => (
            <SelectItem key={value} value={value}>
              {THREAD_TYPE_LABELS[value]}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}

export function VisibilityControl({ visibility }: { visibility: string }) {
  const id = useId();
  const { save, pending } = useThreadEditor();
  const current = (VISIBILITIES.includes(visibility as Visibility) ? visibility : "standard") as Visibility;
  return (
    <div className="space-y-1.5">
      <Label htmlFor={id}>Who can see it</Label>
      <Select value={current} onValueChange={(value) => value !== current && save({ visibility: value })} disabled={pending}>
        <SelectTrigger id={id} className="w-full" aria-describedby={`${id}-help`}>
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {VISIBILITIES.map((value) => (
            <SelectItem key={value} value={value}>
              {VISIBILITY_HELP[value].label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      <p id={`${id}-help`} className="text-xs text-muted-foreground">
        {VISIBILITY_HELP[current].help}
      </p>
    </div>
  );
}

export function PriorityControl({ priority }: { priority: boolean }) {
  const id = useId();
  const { save, pending } = useThreadEditor();
  return (
    <div className="flex items-start justify-between gap-3">
      <div>
        <Label htmlFor={id}>Priority</Label>
        <p className="text-xs text-muted-foreground">Shown first in your lists.</p>
      </div>
      <Switch id={id} checked={priority} disabled={pending} onCheckedChange={(checked) => save({ priority: checked })} />
    </div>
  );
}

export function TargetDateControl({ targetDate, timeZone }: { targetDate: Date | string | null; timeZone: string }) {
  const id = useId();
  const { save, pending } = useThreadEditor();
  const initial = toDateInputValue(targetDate, timeZone);
  const [draft, setDraft] = useState(initial);
  // Enter and blur can both commit; only the first one for a value saves.
  const committed = useRef(initial);

  function commit(value: string) {
    if (value === committed.current) return;
    const previous = committed.current;
    committed.current = value;
    save(
      { targetDate: value ? fromDateInputValue(value, timeZone) : null },
      { success: value ? "Date saved" : "Date cleared", onError: () => (committed.current = previous) },
    );
  }

  return (
    <div className="space-y-1.5">
      <Label htmlFor={id}>Date in mind</Label>
      <div className="flex gap-2">
        <Input
          id={id}
          type="date"
          value={draft}
          disabled={pending}
          onChange={(event) => setDraft(event.target.value)}
          onBlur={() => commit(draft)}
          onKeyDown={(event) => event.key === "Enter" && commit(draft)}
          aria-describedby={`${id}-help`}
        />
        {initial ? (
          <Button
            variant="ghost"
            size="icon"
            aria-label="Clear the date in mind"
            disabled={pending}
            onClick={() => {
              setDraft("");
              commit("");
            }}
          >
            <X className="h-4 w-4" />
          </Button>
        ) : null}
      </div>
      <p id={`${id}-help`} className="text-xs text-muted-foreground">
        Optional. A date you have in mind, nothing more.
      </p>
    </div>
  );
}

export function DomainsControl({ domains, selected }: { domains: DomainLike[]; selected: string[] }) {
  const { save, pending } = useThreadEditor();
  const [current, setCurrent] = useState(selected);
  if (!domains.length) {
    return (
      <div className="space-y-1.5">
        <p className="text-sm font-medium">Domains</p>
        <p className="text-xs text-muted-foreground">
          No domains yet.{" "}
          <Link href="/threads/domains" className="text-primary underline-offset-2 hover:underline">
            Set some up
          </Link>
        </p>
      </div>
    );
  }
  return (
    <fieldset className="space-y-1.5">
      <legend className="text-sm font-medium">Domains</legend>
      <DomainToggles
        domains={domains}
        selected={current}
        disabled={pending}
        onChange={(next) => {
          const previous = current;
          setCurrent(next);
          save({ domainIds: next }, { success: "Domains saved", onError: () => setCurrent(previous) });
        }}
      />
    </fieldset>
  );
}

export function CurriculumControl({
  curriculum,
  curriculums,
}: {
  curriculum: { id: number; name: string } | null;
  curriculums: CurriculumOption[];
}) {
  const id = useId();
  const { save, pending } = useThreadEditor();
  const value = curriculum ? String(curriculum.id) : NONE;
  const options = curriculum && !curriculums.some((item) => item.id === curriculum.id) ? [curriculum, ...curriculums] : curriculums;
  return (
    <div className="space-y-1.5">
      <Label htmlFor={id}>Linked curriculum</Label>
      {options.length ? (
        <Select
          value={value}
          disabled={pending}
          onValueChange={(next) =>
            next !== value && save({ curriculumId: next === NONE ? null : Number(next) }, { success: next === NONE ? "Curriculum unlinked" : "Curriculum linked" })
          }
        >
          <SelectTrigger id={id} className="w-full">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={NONE}>None</SelectItem>
            {options.map((item) => (
              <SelectItem key={item.id} value={String(item.id)}>
                {item.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      ) : (
        <p className="text-xs text-muted-foreground">
          You have no curriculums. They live in{" "}
          <Link href="/learning" className="text-primary underline-offset-2 hover:underline">
            Learning
          </Link>
          .
        </p>
      )}
      {curriculum ? (
        <Link
          href={`/curriculum/${curriculum.id}`}
          className="inline-flex items-center gap-1 rounded-md text-xs text-primary outline-none underline-offset-2 hover:underline focus-visible:ring-[3px] focus-visible:ring-ring/50"
        >
          <BookMarked className="h-3 w-3" aria-hidden />
          Open {curriculum.name}
        </Link>
      ) : null}
    </div>
  );
}

type ThreadLink = { label: string; url: string };

export function parseLinks(value: unknown): ThreadLink[] {
  if (!Array.isArray(value)) return [];
  return value.filter(
    (item): item is ThreadLink =>
      typeof item === "object" && item !== null && typeof item.label === "string" && typeof item.url === "string",
  );
}

export function LinksControl({ links }: { links: ThreadLink[] }) {
  const id = useId();
  const { save, pending } = useThreadEditor();
  const [adding, setAdding] = useState(false);
  const [label, setLabel] = useState("");
  const [url, setUrl] = useState("");
  const valid = label.trim().length > 0 && /^https?:\/\/\S+$/i.test(url.trim());

  function add(event: React.FormEvent) {
    event.preventDefault();
    if (!valid) return;
    save(
      { links: [...links, { label: label.trim(), url: url.trim() }] },
      {
        success: "Link added",
        onSuccess: () => {
          setLabel("");
          setUrl("");
          setAdding(false);
        },
      },
    );
  }

  return (
    <div className="space-y-2">
      <p className="text-sm font-medium">Links</p>
      {links.length ? (
        <ul className="space-y-1">
          {links.map((link, index) => (
            <li key={`${link.url}-${index}`} className="flex items-center justify-between gap-2 text-sm">
              <ExternalLink href={link.url} className="inline-flex min-w-0 items-start gap-1.5">
                <Link2 className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden />
                <span className="min-w-0 [overflow-wrap:anywhere]">{link.label}</span>
              </ExternalLink>
              <Button
                variant="ghost"
                size="icon"
                className="h-7 w-7 shrink-0 text-muted-foreground"
                disabled={pending}
                aria-label={`Remove link ${link.label}`}
                onClick={() => save({ links: links.filter((_, i) => i !== index) }, { success: "Link removed" })}
              >
                <X className="h-3.5 w-3.5" />
              </Button>
            </li>
          ))}
        </ul>
      ) : null}
      {adding ? (
        <form onSubmit={add} className="space-y-2 rounded-md border p-3">
          <div className="space-y-1">
            <Label htmlFor={`${id}-label`} className="text-xs">
              Label
            </Label>
            <Input id={`${id}-label`} value={label} onChange={(event) => setLabel(event.target.value)} maxLength={120} placeholder="e.g. Recipe notes" autoFocus />
          </div>
          <div className="space-y-1">
            <Label htmlFor={`${id}-url`} className="text-xs">
              Address
            </Label>
            <Input
              id={`${id}-url`}
              type="url"
              inputMode="url"
              value={url}
              onChange={(event) => setUrl(event.target.value)}
              maxLength={2000}
              placeholder="https://example.com/notes"
              aria-describedby={`${id}-url-help`}
            />
            <p id={`${id}-url-help`} className="text-xs text-muted-foreground">
              Links that start with http:// or https://.
            </p>
          </div>
          <div className="flex gap-2">
            <Button size="sm" type="submit" disabled={pending || !valid}>
              Add link
            </Button>
            <Button size="sm" type="button" variant="ghost" onClick={() => setAdding(false)}>
              Cancel
            </Button>
          </div>
        </form>
      ) : (
        <Button variant="ghost" size="sm" className="px-2 text-muted-foreground" onClick={() => setAdding(true)} disabled={links.length >= 30}>
          <Plus className="mr-1.5 h-3.5 w-3.5" aria-hidden />
          Add a link
        </Button>
      )}
    </div>
  );
}
