"use client";

import { useState, useTransition } from "react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Timer } from "lucide-react";
import { createTimeLog } from "@/actions/timelog";
import { toast } from "sonner";
import type { DashboardCurriculum } from "@/types";

const QUICK_MINUTES = [15, 30, 45, 60, 90, 120];

interface QuickLogDialogProps {
  curriculums: DashboardCurriculum[];
}

export function QuickLogDialog({ curriculums }: QuickLogDialogProps) {
  const [open, setOpen] = useState(false);
  const [isPending, startTransition] = useTransition();
  const [selectedCurriculum, setSelectedCurriculum] = useState<string>("");
  const [selectedPhase, setSelectedPhase] = useState<string>("");
  const [minutes, setMinutes] = useState<string>("30");

  const curriculum = curriculums.find((c) => c.id.toString() === selectedCurriculum);

  function handleSubmit(formData: FormData) {
    if (!selectedCurriculum) {
      toast.error("Select a curriculum");
      return;
    }
    const parsedId = Number(selectedCurriculum);
    if (!Number.isFinite(parsedId)) {
      toast.error("Invalid curriculum selection");
      return;
    }

    formData.set("date", new Date().toISOString());
    formData.set("minutes", minutes);
    if (selectedPhase) formData.set("phaseId", selectedPhase);

    startTransition(async () => {
      try {
        await createTimeLog(parsedId, formData);
        toast.success("Time logged!");
        setOpen(false);
        setSelectedCurriculum("");
        setSelectedPhase("");
        setMinutes("30");
      } catch (err) {
        const message = err instanceof Error ? err.message : "Unknown error";
        console.error("Failed to log time:", err);
        toast.error(`Failed to log time: ${message}`);
      }
    });
  }

  if (curriculums.length === 0) return null;

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="outline" size="sm">
          <Timer className="mr-2 h-4 w-4" />
          Quick Log
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-sm">
        <DialogHeader>
          <DialogTitle className="font-mono">Log Time</DialogTitle>
        </DialogHeader>

        <form action={handleSubmit} className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="quick-log-curriculum">Curriculum</Label>
            <Select value={selectedCurriculum} onValueChange={(v) => { setSelectedCurriculum(v); setSelectedPhase(""); }}>
              <SelectTrigger id="quick-log-curriculum">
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
              <Label htmlFor="quick-log-phase">Phase (optional)</Label>
              <Select value={selectedPhase} onValueChange={setSelectedPhase}>
                <SelectTrigger id="quick-log-phase">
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
            <Label htmlFor="quick-log-minutes">Minutes</Label>
            <div className="flex flex-wrap gap-2 mb-2" role="group" aria-label="Quick minute choices">
              {QUICK_MINUTES.map((m) => (
                <Button
                  key={m}
                  type="button"
                  variant={minutes === m.toString() ? "default" : "outline"}
                  size="sm"
                  aria-pressed={minutes === m.toString()}
                  onClick={() => setMinutes(m.toString())}
                >
                  {m}m
                </Button>
              ))}
            </div>
            <Input
              id="quick-log-minutes"
              type="number"
              min={1}
              max={1440}
              value={minutes}
              onChange={(e) => setMinutes(e.target.value)}
              placeholder="Custom minutes"
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="description">What did you work on?</Label>
            <Input id="description" name="description" placeholder="Optional note" />
          </div>

          <Button type="submit" className="w-full" disabled={isPending || !selectedCurriculum}>
            {isPending ? "Logging..." : "Log Time"}
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}
