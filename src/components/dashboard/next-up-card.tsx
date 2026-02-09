"use client";

import { useRouter } from "next/navigation";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Play, ChevronRight, Clock } from "lucide-react";
import type { NextUpData } from "@/queries/next-up";

interface NextUpCardProps {
  data: NextUpData;
}

export function NextUpCard({ data }: NextUpCardProps) {
  const router = useRouter();

  if (!data) return null;

  const handleStart = (e: React.MouseEvent) => {
    e.stopPropagation();
    window.dispatchEvent(
      new CustomEvent("timer-start-request", {
        detail: {
          curriculumId: String(data.curriculumId),
          phaseId: String(data.phaseId),
        },
      })
    );
    router.push(`/curriculum/${data.curriculumId}/phase/${data.phaseId}`);
  };

  const handleCardClick = () => {
    router.push(`/curriculum/${data.curriculumId}/phase/${data.phaseId}`);
  };

  return (
    <Card
      className="p-4 mb-4 cursor-pointer hover:bg-accent/50 active:bg-accent/70 transition-colors relative overflow-hidden"
      onClick={handleCardClick}
    >
      <div
        className="absolute top-0 left-0 w-1 h-full"
        style={{ backgroundColor: data.curriculumColor }}
      />
      <div className="pl-3 flex items-center justify-between gap-3">
        <div className="min-w-0 flex-1">
          <p className="text-xs text-muted-foreground font-medium mb-1">Next Up</p>
          <div className="flex items-center gap-1.5 text-xs text-muted-foreground mb-1">
            {data.curriculumIcon && (
              <span className="text-sm">{data.curriculumIcon}</span>
            )}
            <span className="truncate">{data.curriculumName}</span>
            <ChevronRight className="h-3 w-3 shrink-0" />
            <span className="truncate">Phase {data.phaseNumber}</span>
          </div>
          <p className="font-mono font-semibold text-sm truncate">{data.topicName}</p>
          {data.estimatedHours != null && (
            <div className="flex items-center gap-1 mt-1 text-xs text-muted-foreground">
              <Clock className="h-3 w-3" />
              <span>{data.estimatedHours}h estimated</span>
            </div>
          )}
        </div>
        <Button
          size="sm"
          className="shrink-0 gap-1.5"
          onClick={handleStart}
        >
          <Play className="h-3.5 w-3.5" />
          Start
        </Button>
      </div>
    </Card>
  );
}
