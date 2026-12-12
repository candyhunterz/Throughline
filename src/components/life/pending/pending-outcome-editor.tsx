"use client";

import { useState, useTransition } from "react";
import { Pencil } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { getOutcomeAction } from "@/actions/life-ui-b";
import { friendlyError } from "@/components/life/friendly-error";
import { OutcomeDetailSheet } from "@/components/life/outcomes/outcome-detail-sheet";
import type { DomainOption, OutcomeItem, ThreadOption } from "@/components/life/outcomes/types";

/**
 * "Edit before confirming": opens the outcome's detail sheet straight into its edit form,
 * so the person can correct what the agent reported and then confirm it there.
 */
export function PendingOutcomeEditor({
  id,
  threads,
  domains,
  timeZone,
}: {
  id: string;
  threads: ThreadOption[];
  domains: DomainOption[];
  timeZone: string;
}) {
  const [outcome, setOutcome] = useState<OutcomeItem | null>(null);
  const [open, setOpen] = useState(false);
  const [loading, startLoading] = useTransition();

  function openEditor() {
    setOpen(true);
    startLoading(async () => {
      const result = await getOutcomeAction(id);
      if (result.ok) setOutcome(result.data as unknown as OutcomeItem);
      else {
        toast.error(friendlyError(result.error));
        setOpen(false);
      }
    });
  }

  return (
    <>
      <Button size="sm" variant="outline" onClick={openEditor} disabled={loading}>
        <Pencil /> Edit before confirming
      </Button>
      <OutcomeDetailSheet
        outcome={outcome}
        open={open}
        onOpenChange={setOpen}
        onChange={(_, fresh) => setOutcome(fresh)}
        threads={threads}
        domains={domains}
        timeZone={timeZone}
        editOnOpen
      />
    </>
  );
}
