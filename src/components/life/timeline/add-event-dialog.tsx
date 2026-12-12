"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import type { DomainOption, ThreadOption } from "@/components/life/outcomes/types";
import { useDiscardGuard } from "@/components/life/writing-guard";
import { EventForm } from "./event-form";

export function AddEventDialog({
  threads,
  domains,
  timeZone,
  defaultThreadIds,
  label = "Add a life event",
  variant = "default",
  size = "default",
}: {
  threads: ThreadOption[];
  domains: DomainOption[];
  timeZone: string;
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
  const guard = useDiscardGuard(dirty);

  function close() {
    setOpen(false);
    setDirty(false);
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
          <DialogTitle className="font-mono">Add a life event</DialogTitle>
          <DialogDescription>
            A move, a trip, a first, a turning point, or something you hope for. A rough date is enough.
          </DialogDescription>
        </DialogHeader>
        <EventForm
          key={formKey}
          threads={threads}
          domains={domains}
          timeZone={timeZone}
          defaultThreadIds={defaultThreadIds}
          onDirtyChange={setDirty}
          onCancel={() => handleOpenChange(false)}
          onDone={() => {
            router.refresh();
            close();
          }}
        />
      </DialogContent>
    </Dialog>
  );
}
