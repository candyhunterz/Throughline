"use client";

import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Card } from "@/components/ui/card";
import { Plus, X } from "lucide-react";
import { createPhase } from "@/actions/phase";
import { toast } from "sonner";

interface AddPhaseFormProps {
  curriculumId: number;
}

export function AddPhaseForm({ curriculumId }: AddPhaseFormProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [isPending, startTransition] = useTransition();

  function handleSubmit(formData: FormData) {
    startTransition(async () => {
      try {
        await createPhase(curriculumId, formData);
        toast.success("Phase added");
        setIsOpen(false);
      } catch {
        toast.error("Failed to add phase");
      }
    });
  }

  if (!isOpen) {
    return (
      <Button variant="outline" className="w-full" onClick={() => setIsOpen(true)}>
        <Plus className="mr-2 h-4 w-4" />
        Add Phase
      </Button>
    );
  }

  return (
    <Card className="p-4">
      <div className="flex items-center justify-between mb-4">
        <h3 className="font-mono text-sm font-semibold">New Phase</h3>
        <Button variant="ghost" size="icon" className="h-6 w-6" onClick={() => setIsOpen(false)}>
          <X className="h-4 w-4" />
        </Button>
      </div>

      <form action={handleSubmit} className="space-y-3">
        <div className="space-y-1.5">
          <Label htmlFor="phase-name">Name</Label>
          <Input id="phase-name" name="name" placeholder="e.g. Foundations" required />
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="phase-desc">Description</Label>
          <Textarea id="phase-desc" name="description" placeholder="Brief summary" rows={2} />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="space-y-1.5">
            <Label htmlFor="weekStart">Week start</Label>
            <Input id="weekStart" name="weekStart" type="number" min={1} defaultValue={1} required />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="weekEnd">Week end</Label>
            <Input id="weekEnd" name="weekEnd" type="number" min={1} defaultValue={4} required />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="estimatedHours">Est. hours</Label>
            <Input id="estimatedHours" name="estimatedHours" type="number" min={0} step={0.5} defaultValue={0} />
          </div>
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="checkpoint">Checkpoint</Label>
          <Input id="checkpoint" name="checkpoint" placeholder="Prove you can..." />
        </div>

        <div className="flex gap-2 justify-end">
          <Button type="button" variant="ghost" onClick={() => setIsOpen(false)}>Cancel</Button>
          <Button type="submit" disabled={isPending}>
            {isPending ? "Adding..." : "Add Phase"}
          </Button>
        </div>
      </form>
    </Card>
  );
}
