"use client";

import { useOptimistic, useTransition } from "react";
import { Checkbox } from "@/components/ui/checkbox";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { toggleTopic, deleteTopic } from "@/actions/topic";
import { cn } from "@/lib/utils";
import { TAG_COLORS } from "@/lib/constants";
import { ExternalLink, Trash2, GripVertical } from "lucide-react";
import type { Topic } from "@/generated/prisma/client";
import React from "react";

interface TopicRowProps {
  topic: Topic;
  curriculumId: number;
  phaseId: number;
  dragHandleProps?: React.HTMLAttributes<HTMLButtonElement>;
}

export function TopicRow({ topic, curriculumId, phaseId, dragHandleProps }: TopicRowProps) {
  const [isPending, startTransition] = useTransition();
  const [optimisticCompleted, setOptimisticCompleted] = useOptimistic(topic.completed);

  function handleToggle() {
    setOptimisticCompleted(!optimisticCompleted);
    startTransition(() => toggleTopic(topic.id, curriculumId, phaseId));
  }

  function handleDelete() {
    startTransition(() => deleteTopic(topic.id, curriculumId, phaseId));
  }

  return (
    <div className="flex items-center gap-3 p-2 rounded-md hover:bg-accent/50 group transition-colors">
      {dragHandleProps && (
        <button
          className="cursor-grab opacity-100 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity touch-none"
          {...dragHandleProps}
        >
          <GripVertical className="h-4 w-4 text-muted-foreground" />
        </button>
      )}

      <Checkbox
        checked={optimisticCompleted}
        onCheckedChange={handleToggle}
        disabled={isPending}
        className="shrink-0"
      />

      <div className="flex-1 min-w-0">
        <span className={cn(
          "text-sm transition-all",
          optimisticCompleted && "line-through text-muted-foreground"
        )}>
          {topic.name}
        </span>

        {topic.courseName && (
          <span className="text-xs text-muted-foreground ml-2">
            {topic.resourceUrl ? (
              <a
                href={topic.resourceUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="hover:text-primary inline-flex items-center gap-1"
                onClick={(e) => e.stopPropagation()}
              >
                {topic.courseName}
                <ExternalLink className="h-3 w-3" />
              </a>
            ) : (
              topic.courseName
            )}
          </span>
        )}

        {topic.tags && topic.tags.length > 0 && (
          <div className="flex gap-1 mt-1">
            {topic.tags.map((tag) => {
              const colors = TAG_COLORS[tag];
              return (
                <Badge
                  key={tag}
                  variant="outline"
                  className={cn(
                    "text-[10px] px-1.5 py-0",
                    colors?.bg,
                    colors?.text,
                    colors?.border
                  )}
                >
                  {tag}
                </Badge>
              );
            })}
          </div>
        )}
      </div>

      <div className="flex items-center gap-2 text-xs text-muted-foreground shrink-0">
        {topic.estimatedHours != null && topic.estimatedHours > 0 && (
          <span>{topic.estimatedHours}h</span>
        )}
        {topic.cost != null && topic.cost > 0 && (
          <span>${topic.cost}</span>
        )}
        <Button
          variant="ghost"
          size="icon"
          className="h-8 w-8 sm:h-6 sm:w-6 opacity-100 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity"
          onClick={handleDelete}
          disabled={isPending}
        >
          <Trash2 className="h-3 w-3 text-destructive" />
        </Button>
      </div>
    </div>
  );
}
