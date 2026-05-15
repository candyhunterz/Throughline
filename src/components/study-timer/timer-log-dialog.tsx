"use client";

import { useState, useEffect, useTransition } from "react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { createTimeLog } from "@/actions/timelog";
import { useTimer } from "@/contexts/timer-context";
import { toast } from "sonner";

interface TimerLogDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  defaultMinutes: number;
  curriculums: {
    id: number;
    name: string;
    icon: string | null;
    phases: { id: number; name: string; phaseNumber: number }[];
  }[];
  onLogged: () => void;
}

export function TimerLogDialog({
  open,
  onOpenChange,
  defaultMinutes,
  curriculums,
  onLogged,
}: TimerLogDialogProps) {
  const { selectedCurriculumId, selectedPhaseId } = useTimer();
  const [isPending, startTransition] = useTransition();

  const [curriculumId, setCurriculumId] = useState("");
  const [phaseId, setPhaseId] = useState("");
  const [minutes, setMinutes] = useState("");
  const [description, setDescription] = useState("");

  // Sync from timer context + defaultMinutes when dialog opens
  useEffect(() => {
    if (open) {
      // The dialog form intentionally resets from the timer snapshot each time it opens.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setCurriculumId(selectedCurriculumId || "");
      setPhaseId(selectedPhaseId || "");
      setMinutes(defaultMinutes.toString());
      setDescription("");
    }
  }, [open, selectedCurriculumId, selectedPhaseId, defaultMinutes]);

  const curriculum = curriculums.find((c) => c.id.toString() === curriculumId);

  function handleSubmit(formData: FormData) {
    if (!curriculumId) {
      toast.error("Select a curriculum");
      return;
    }

    const mins = parseInt(minutes);
    if (!mins || mins < 1) {
      toast.error("Minutes must be at least 1");
      return;
    }

    formData.set("date", new Date().toISOString());
    formData.set("minutes", minutes);
    if (phaseId) formData.set("phaseId", phaseId);

    const parsedId = Number(curriculumId);
    if (!Number.isFinite(parsedId)) {
      toast.error("Invalid curriculum selection");
      return;
    }

    startTransition(async () => {
      try {
        await createTimeLog(parsedId, formData);
        toast.success("Study session logged!");
        onLogged();
      } catch (err) {
        const message = err instanceof Error ? err.message : "Unknown error";
        console.error("Failed to log time:", err);
        toast.error(`Failed to log time: ${message}`);
      }
    });
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-sm">
        <DialogHeader>
          <DialogTitle className="font-mono">Log Study Session</DialogTitle>
        </DialogHeader>

        <form action={handleSubmit} className="space-y-4">
          <div className="space-y-2">
            <Label>Curriculum</Label>
            <Select
              value={curriculumId}
              onValueChange={(v) => {
                setCurriculumId(v);
                setPhaseId("");
              }}
            >
              <SelectTrigger>
                <SelectValue placeholder="Select curriculum" />
              </SelectTrigger>
              <SelectContent>
                {curriculums.map((c) => (
                  <SelectItem key={c.id} value={c.id.toString()}>
                    {c.icon} {c.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {curriculum && curriculum.phases.length > 0 && (
            <div className="space-y-2">
              <Label>Phase (optional)</Label>
              <Select value={phaseId} onValueChange={setPhaseId}>
                <SelectTrigger>
                  <SelectValue placeholder="Select phase" />
                </SelectTrigger>
                <SelectContent>
                  {curriculum.phases.map((p) => (
                    <SelectItem key={p.id} value={p.id.toString()}>
                      Phase {p.phaseNumber}: {p.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          )}

          <div className="space-y-2">
            <Label>Minutes</Label>
            <Input
              type="number"
              min={1}
              max={1440}
              value={minutes}
              onChange={(e) => setMinutes(e.target.value)}
              placeholder="Minutes studied"
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="timer-description">What did you work on?</Label>
            <Input
              id="timer-description"
              name="description"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Optional note"
            />
          </div>

          <Button
            type="submit"
            className="w-full"
            disabled={isPending || !curriculumId}
          >
            {isPending ? "Logging..." : "Log Session"}
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}
