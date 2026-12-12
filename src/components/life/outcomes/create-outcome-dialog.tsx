"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Info, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { OutcomeStatusBadge } from "@/components/life/badges";
import { formatLifeDate } from "@/components/life/format";
import { OutcomeForm, type PossibleDuplicate } from "./outcome-form";
import type { DomainOption, ThreadOption } from "./types";

export function CreateOutcomeDialog({
  threads,
  domains,
  timeZone,
  onOpenOutcome,
}: {
  threads: ThreadOption[];
  domains: DomainOption[];
  timeZone: string;
  onOpenOutcome?: (id: string) => void;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [formKey, setFormKey] = useState(0);
  const [similar, setSimilar] = useState<{ createdTitle: string; items: PossibleDuplicate[] } | null>(null);

  function handleOpenChange(next: boolean) {
    setOpen(next);
    if (!next) {
      setSimilar(null);
      setFormKey((key) => key + 1);
    }
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogTrigger asChild>
        <Button>
          <Plus /> Record an outcome
        </Button>
      </DialogTrigger>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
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
                  in your ledger. If they are the same, you can keep one and delete the other. If not, there is nothing to do.
                </p>
                <ul className="space-y-1.5">
                  {similar.items.map((item) => (
                    <li key={item.id} className="flex flex-wrap items-center gap-2">
                      {onOpenOutcome ? (
                        <button
                          type="button"
                          className="rounded-sm font-medium underline-offset-2 outline-none hover:underline focus-visible:ring-[3px] focus-visible:ring-ring/50"
                          onClick={() => {
                            handleOpenChange(false);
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
              <Button onClick={() => handleOpenChange(false)}>Done</Button>
            </div>
          </div>
        ) : (
          <OutcomeForm
            key={formKey}
            threads={threads}
            domains={domains}
            timeZone={timeZone}
            onCancel={() => handleOpenChange(false)}
            onDone={(result) => {
              router.refresh();
              if (result.kind === "created" && result.possibleDuplicates.length) {
                setSimilar({ createdTitle: result.outcome.title, items: result.possibleDuplicates });
                return;
              }
              handleOpenChange(false);
            }}
          />
        )}
      </DialogContent>
    </Dialog>
  );
}
