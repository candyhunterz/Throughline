"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { DependencyTimeline } from "./dependency-timeline";
import { GitBranch, ChevronDown, ChevronUp } from "lucide-react";

interface DependencyTimelineToggleProps {
  phases: { id: number; name: string; phaseNumber: number; weekStart: number; weekEnd: number; status: string; dependencies: number[] }[];
}

export function DependencyTimelineToggle({ phases }: DependencyTimelineToggleProps) {
  const [isOpen, setIsOpen] = useState(false);

  const hasDependencies = phases.some((p) => p.dependencies && p.dependencies.length > 0);
  if (!hasDependencies && phases.length < 2) return null;

  return (
    <div className="mb-6">
      <Button
        variant="outline"
        size="sm"
        className="w-full gap-2"
        onClick={() => setIsOpen(!isOpen)}
      >
        <GitBranch className="h-4 w-4" />
        Dependency Timeline
        {isOpen ? <ChevronUp className="h-4 w-4 ml-auto" /> : <ChevronDown className="h-4 w-4 ml-auto" />}
      </Button>
      {isOpen && (
        <div className="mt-4 overflow-x-auto rounded-lg border border-border p-4 bg-card">
          <DependencyTimeline phases={phases} />
        </div>
      )}
    </div>
  );
}
