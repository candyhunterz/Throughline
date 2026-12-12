"use client";

import { useId, useState } from "react";
import { useRouter } from "next/navigation";
import { ChevronDown, Plus } from "lucide-react";
import { createThreadAction } from "@/actions/life";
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
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { fromDateInputValue } from "@/components/life/format";
import { cn } from "@/lib/utils";
import {
  THREAD_STATUSES,
  THREAD_STATUS_LABELS,
  THREAD_TYPES,
  THREAD_TYPE_LABELS,
  VISIBILITIES,
  type Visibility,
} from "@/lib/life/constants";
import type { DomainLike } from "./domain-chip";
import { DomainToggles } from "./domain-toggles";
import { VisibilityChoice } from "./visibility-choice";
import { useLifeAction } from "./use-life-action";

const NONE = "none";

export type CurriculumOption = { id: number; name: string };

export function CreateThreadDialog({
  domains,
  curriculums,
  timeZone,
  label = "New thread",
  variant = "default",
  defaultDomainId,
}: {
  domains: DomainLike[];
  curriculums: CurriculumOption[];
  timeZone: string;
  label?: string;
  variant?: "default" | "outline" | "secondary" | "ghost";
  defaultDomainId?: string;
}) {
  const formId = useId();
  const router = useRouter();
  const { pending, run } = useLifeAction();
  const [open, setOpen] = useState(false);
  const [more, setMore] = useState(false);
  const [title, setTitle] = useState("");
  const [type, setType] = useState<string>(NONE);
  const [status, setStatus] = useState<string>("active");
  const [domainIds, setDomainIds] = useState<string[]>(defaultDomainId ? [defaultDomainId] : []);
  const [description, setDescription] = useState("");
  const [motivation, setMotivation] = useState("");
  const [currentFocus, setCurrentFocus] = useState("");
  const [targetDate, setTargetDate] = useState("");
  const [visibility, setVisibility] = useState<Visibility>("standard");
  const [curriculumId, setCurriculumId] = useState<string>(NONE);

  function reset() {
    setMore(false);
    setTitle("");
    setType(NONE);
    setStatus("active");
    setDomainIds(defaultDomainId ? [defaultDomainId] : []);
    setDescription("");
    setMotivation("");
    setCurrentFocus("");
    setTargetDate("");
    setVisibility("standard");
    setCurriculumId(NONE);
  }

  function submit(event: React.FormEvent) {
    event.preventDefault();
    if (!title.trim()) return;
    const input = {
      title: title.trim(),
      ...(type !== NONE ? { type } : {}),
      status,
      ...(domainIds.length ? { domainIds } : {}),
      ...(description.trim() ? { description } : {}),
      ...(motivation.trim() ? { motivation } : {}),
      ...(currentFocus.trim() ? { currentFocus } : {}),
      ...(targetDate ? { targetDate: fromDateInputValue(targetDate, timeZone) } : {}),
      visibility,
      ...(curriculumId !== NONE ? { curriculumId: Number(curriculumId) } : {}),
    };
    run(() => createThreadAction(input), {
      success: "Thread added",
      refresh: false,
      onSuccess: (thread) => {
        setOpen(false);
        reset();
        router.push(`/threads/${thread.id}`);
      },
    });
  }

  const field = (name: string) => `${formId}-${name}`;

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (!next) reset();
      }}
    >
      <DialogTrigger asChild>
        <Button variant={variant}>
          <Plus className="mr-2 h-4 w-4" aria-hidden />
          {label}
        </Button>
      </DialogTrigger>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="font-mono">New thread</DialogTitle>
          <DialogDescription>
            A thread is anything that runs through your life: a project, a practice, a curiosity. A title is enough to
            start.
          </DialogDescription>
        </DialogHeader>

        <form id={formId} onSubmit={submit} className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor={field("title")}>Title</Label>
            <Input
              id={field("title")}
              value={title}
              onChange={(event) => setTitle(event.target.value)}
              placeholder="e.g. Learning to make sourdough"
              maxLength={160}
              required
              autoFocus
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor={field("type")}>Kind of thread</Label>
              <Select value={type} onValueChange={setType}>
                <SelectTrigger id={field("type")} className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={NONE}>Not sure yet</SelectItem>
                  {THREAD_TYPES.map((value) => (
                    <SelectItem key={value} value={value}>
                      {THREAD_TYPE_LABELS[value]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label htmlFor={field("status")}>Where it stands</Label>
              <Select value={status} onValueChange={setStatus}>
                <SelectTrigger id={field("status")} className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {THREAD_STATUSES.filter((value) => value !== "archived").map((value) => (
                    <SelectItem key={value} value={value}>
                      {THREAD_STATUS_LABELS[value]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          {domains.length ? (
            <fieldset className="space-y-2">
              <legend className="text-sm font-medium">Domains</legend>
              <DomainToggles domains={domains} selected={domainIds} onChange={setDomainIds} />
            </fieldset>
          ) : null}

          <button
            type="button"
            onClick={() => setMore((value) => !value)}
            aria-expanded={more}
            aria-controls={field("more")}
            className="flex items-center gap-1 rounded-md text-sm text-muted-foreground outline-none hover:text-foreground focus-visible:ring-[3px] focus-visible:ring-ring/50"
          >
            <ChevronDown className={cn("h-4 w-4 transition-transform", more && "rotate-180")} aria-hidden />
            {more ? "Fewer details" : "More details (all optional)"}
          </button>

          {more ? (
            <div id={field("more")} className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor={field("description")}>Description</Label>
                <Textarea
                  id={field("description")}
                  value={description}
                  onChange={(event) => setDescription(event.target.value)}
                  placeholder="What is this thread about?"
                  rows={2}
                  maxLength={4000}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor={field("motivation")}>Why it matters to you</Label>
                <Textarea
                  id={field("motivation")}
                  value={motivation}
                  onChange={(event) => setMotivation(event.target.value)}
                  placeholder="e.g. Weekend mornings feel better with something baking"
                  rows={2}
                  maxLength={2000}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor={field("focus")}>Current focus</Label>
                <Input
                  id={field("focus")}
                  value={currentFocus}
                  onChange={(event) => setCurrentFocus(event.target.value)}
                  placeholder="e.g. Keeping a starter alive"
                  maxLength={500}
                />
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-2">
                  <Label htmlFor={field("target")}>Date in mind</Label>
                  <Input
                    id={field("target")}
                    type="date"
                    value={targetDate}
                    onChange={(event) => setTargetDate(event.target.value)}
                  />
                </div>
                {curriculums.length ? (
                  <div className="space-y-2">
                    <Label htmlFor={field("curriculum")}>Linked curriculum</Label>
                    <Select value={curriculumId} onValueChange={setCurriculumId}>
                      <SelectTrigger id={field("curriculum")} className="w-full">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value={NONE}>None</SelectItem>
                        {curriculums.map((curriculum) => (
                          <SelectItem key={curriculum.id} value={String(curriculum.id)}>
                            {curriculum.name}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                ) : null}
              </div>
              <VisibilityChoice
                name={field("visibility")}
                value={visibility}
                onChange={setVisibility}
                options={VISIBILITIES}
              />
            </div>
          ) : null}
        </form>

        <DialogFooter>
          <Button variant="outline" type="button" onClick={() => setOpen(false)} disabled={pending}>
            Cancel
          </Button>
          <Button type="submit" form={formId} disabled={pending || !title.trim()}>
            {pending ? "Adding…" : "Add thread"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
