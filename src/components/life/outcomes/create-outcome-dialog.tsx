"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Info, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { OutcomeStatusBadge } from "@/components/life/badges";
import { formatLifeDate } from "@/components/life/format";
import { useDiscardGuard } from "@/components/life/writing-guard";
import { OutcomeForm, type PossibleDuplicate } from "./outcome-form";
import type { DomainOption, ThreadOption } from "./types";

export function CreateOutcomeDialog({
  threads,
  domains,
  timeZone,
  onOpenOutcome,
  defaultThreadIds,
  label = "Record an outcome",
  variant = "default",
  size = "default",
}: {
  threads: ThreadOption[];
  domains: DomainOption[];
  timeZone: string;
  onOpenOutcome?: (id: string) => void;
  /** Threads ticked from the start, such as the thread whose page this opens from. */
  defaultThreadIds?: string[];
  label?: string;
  variant?: "default" | "outline";
  size?: "default" | "sm";
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [formKey, setFormKey] = useState(0);
  const [dirty, setDirty] = useState(false);
  const [similar, setSimilar] = useState<{ createdTitle: string; items: PossibleDuplicate[] } | null>(null);
  const guard = useDiscardGuard(dirty && !similar);

  function close() {
    setOpen(false);
    setDirty(false);
    setSimilar(null);
    setFormKey((key) => key + 1);
  }

  function handleOpenChange(next: boolean) {
    if (next) return setOpen(true);
    guard.requestClose(close);
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogTrigger asChild>
        <Button variant={variant} size={size}>
          <Plus /> {label}
        </Button>
      </DialogTrigger>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
        {guard.dialog}
        <DialogHeader>
          <DialogTitle className="font-mono">{similar ? "Saved" : "Record an outcome"}</DialogTitle>
          <DialogDescription>
            {similar
              ? "One small thing before you go."
              : "Something you made, reached, decided or experienced. Only the title and a rough date are needed."}
          </DialogDescription>
        </DialogHeader>

        {similar ? (
          <div className="space-y-4">
            <div className="flex gap-3 rounded-md border bg-muted/40 p-4 text-sm" role="status">
              <Info className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden />
              <div className="space-y-2">
                <p>
                  “{similar.createdTitle}” looks similar to {similar.items.length === 1 ? "something" : "a few things"} already
                  among your outcomes. If they are the same, you can keep one and delete the other. If not, there is nothing to do.
                </p>
                <ul className="space-y-1.5">
                  {similar.items.map((item) => (
                    <li key={item.id} className="flex flex-wrap items-center gap-2">
                      {onOpenOutcome ? (
                        <button
                          type="button"
                          className="rounded-sm font-medium underline-offset-2 outline-none hover:underline focus-visible:ring-[3px] focus-visible:ring-ring/50"
                          onClick={() => {
                            close();
                            onOpenOutcome(item.id);
                          }}
                        >
                          {item.title}
                        </button>
                      ) : (
                        <span className="font-medium">{item.title}</span>
                      )}
                      <span className="text-xs text-muted-foreground">{formatLifeDate(item.occurredAt, timeZone)}</span>
                      <OutcomeStatusBadge status={item.status} />
                    </li>
                  ))}
                </ul>
              </div>
            </div>
            <div className="flex justify-end">
              <Button onClick={close}>Done</Button>
            </div>
          </div>
        ) : (
          <OutcomeForm
            key={formKey}
            threads={threads}
            domains={domains}
            timeZone={timeZone}
            defaultThreadIds={defaultThreadIds}
            onDirtyChange={setDirty}
            onCancel={() => handleOpenChange(false)}
            onDone={(result) => {
              router.refresh();
              setDirty(false);
              if (result.kind === "created" && result.possibleDuplicates.length) {
                setSimilar({ createdTitle: result.outcome.title, items: result.possibleDuplicates });
                return;
              }
              close();
            }}
          />
        )}
      </DialogContent>
    </Dialog>
  );
}
