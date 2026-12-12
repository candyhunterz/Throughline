"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import type { DomainOption, ThreadOption } from "@/components/life/outcomes/types";
import { EventForm } from "./event-form";

export function AddEventDialog({
  threads,
  domains,
  timeZone,
}: {
  threads: ThreadOption[];
  domains: DomainOption[];
  timeZone: string;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [formKey, setFormKey] = useState(0);

  function handleOpenChange(next: boolean) {
    setOpen(next);
    if (!next) setFormKey((key) => key + 1);
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogTrigger asChild>
        <Button>
          <Plus /> Add a life event
        </Button>
      </DialogTrigger>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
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
          onCancel={() => handleOpenChange(false)}
          onDone={() => {
            router.refresh();
            handleOpenChange(false);
          }}
        />
      </DialogContent>
    </Dialog>
  );
}
