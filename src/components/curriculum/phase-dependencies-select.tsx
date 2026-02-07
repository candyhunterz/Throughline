"use client";

import { useState } from "react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Check, ChevronsUpDown, AlertTriangle } from "lucide-react";
import { cn } from "@/lib/utils";
import { validateNoCycles } from "@/lib/dependency-utils";
import type { Phase } from "@/lib/dependency-utils";

interface PhaseDependenciesSelectProps {
  curriculumId: number;
  phaseId: number;
  phases: Phase[];
  currentDependencies: number[];
  onChange: (deps: number[]) => void;
}

export function PhaseDependenciesSelect({
  curriculumId,
  phaseId,
  phases,
  currentDependencies,
  onChange,
}: PhaseDependenciesSelectProps) {
  const [open, setOpen] = useState(false);
  const [cycleWarning, setCycleWarning] = useState<string | null>(null);

  // Filter out the current phase from selectable options
  const selectablePhases = phases.filter((p) => p.id !== phaseId);

  function handleToggle(targetId: number) {
    const isSelected = currentDependencies.includes(targetId);
    let newDeps: number[];

    if (isSelected) {
      // Removing a dependency is always safe
      newDeps = currentDependencies.filter((id) => id !== targetId);
      setCycleWarning(null);
    } else {
      // Adding a dependency: validate no cycles
      newDeps = [...currentDependencies, targetId];
      const phasesWithProposedDeps = phases.map((p) =>
        p.id === phaseId ? { ...p, dependencies: newDeps } : p
      );
      if (!validateNoCycles(phaseId, newDeps, phasesWithProposedDeps)) {
        const targetPhase = phases.find((p) => p.id === targetId);
        setCycleWarning(
          `Adding "${targetPhase?.name ?? "this phase"}" would create a circular dependency.`
        );
        return;
      }
      setCycleWarning(null);
    }

    onChange(newDeps);
  }

  const selectedNames = selectablePhases
    .filter((p) => currentDependencies.includes(p.id))
    .map((p) => `Phase ${p.phaseNumber}`)
    .join(", ");

  return (
    <div className="space-y-1.5">
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <Button
            variant="outline"
            role="combobox"
            aria-expanded={open}
            className="w-full justify-between h-auto min-h-9 text-left font-normal"
          >
            <span className="truncate text-sm">
              {currentDependencies.length > 0
                ? selectedNames
                : "No dependencies"}
            </span>
            <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
          </Button>
        </PopoverTrigger>
        <PopoverContent className="w-[300px] p-0" align="start">
          <div className="p-2 border-b">
            <p className="text-xs text-muted-foreground font-medium px-1">
              Select phases that must complete first
            </p>
          </div>
          <ScrollArea className="max-h-[200px] overflow-auto">
            <div className="p-1">
              {selectablePhases.length === 0 ? (
                <p className="text-sm text-muted-foreground text-center py-4">
                  No other phases available
                </p>
              ) : (
                selectablePhases.map((phase) => {
                  const isSelected = currentDependencies.includes(phase.id);
                  return (
                    <button
                      key={phase.id}
                      type="button"
                      onClick={() => handleToggle(phase.id)}
                      className={cn(
                        "flex items-center gap-2 w-full rounded-sm px-2 py-1.5 text-sm hover:bg-accent transition-colors text-left",
                        isSelected && "bg-accent/50"
                      )}
                    >
                      <Checkbox
                        checked={isSelected}
                        className="pointer-events-none"
                        tabIndex={-1}
                      />
                      <div className="flex-1 min-w-0">
                        <span className="font-mono text-xs text-muted-foreground mr-1.5">
                          P{phase.phaseNumber}
                        </span>
                        <span className="truncate">{phase.name}</span>
                      </div>
                      {isSelected && (
                        <Check className="h-3.5 w-3.5 text-primary shrink-0" />
                      )}
                    </button>
                  );
                })
              )}
            </div>
          </ScrollArea>
        </PopoverContent>
      </Popover>

      {cycleWarning && (
        <div className="flex items-start gap-1.5 text-xs text-destructive">
          <AlertTriangle className="h-3.5 w-3.5 shrink-0 mt-0.5" />
          <span>{cycleWarning}</span>
        </div>
      )}
    </div>
  );
}
