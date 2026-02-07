"use client";

import { useOptimistic, useTransition } from "react";
import { Checkbox } from "@/components/ui/checkbox";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { EditableText } from "@/components/ui/editable-text";
import { toggleTopic, deleteTopic, updateTopic } from "@/actions/topic";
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

  function handleFieldSave(field: string, value: string | number) {
    const data: Record<string, unknown> = { [field]: value };
    startTransition(async () => {
      await updateTopic(topic.id, curriculumId, phaseId, data);
    });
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
        <div className={cn(
          "text-sm transition-all",
          optimisticCompleted && "line-through text-muted-foreground"
        )}>
          <EditableText
            value={topic.name}
            onSave={(val) => handleFieldSave("name", val)}
            className={cn(
              "text-sm",
              optimisticCompleted && "line-through text-muted-foreground"
            )}
            inputClassName="text-sm"
          />
        </div>

        <div className="flex items-center gap-2 mt-0.5">
          <EditableText
            value={topic.courseName || ""}
            onSave={(val) => handleFieldSave("courseName", val)}
            className="text-xs text-muted-foreground"
            inputClassName="text-xs"
            placeholder="Add course/resource..."
          />
          {topic.resourceUrl && (
            <a
              href={topic.resourceUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="text-muted-foreground hover:text-primary inline-flex items-center"
              onClick={(e) => e.stopPropagation()}
            >
              <ExternalLink className="h-3 w-3" />
            </a>
          )}
        </div>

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
        <EditableText
          value={topic.estimatedHours != null && topic.estimatedHours > 0 ? String(topic.estimatedHours) : ""}
          onSave={(val) => handleFieldSave("estimatedHours", val ? Number(val) : 0)}
          className="text-xs text-muted-foreground"
          inputClassName="text-xs w-12"
          placeholder="hrs"
          type="number"
          min={0}
          step={0.5}
        />
        {topic.estimatedHours != null && topic.estimatedHours > 0 && <span>h</span>}
        <EditableText
          value={topic.cost != null && topic.cost > 0 ? String(topic.cost) : ""}
          onSave={(val) => handleFieldSave("cost", val ? Number(val) : 0)}
          className="text-xs text-muted-foreground"
          inputClassName="text-xs w-14"
          placeholder="cost"
          type="number"
          min={0}
        />
        {topic.cost != null && topic.cost > 0 && <span>$</span>}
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
