"use client";

import { useTransition } from "react";
import { Checkbox } from "@/components/ui/checkbox";
import { Button } from "@/components/ui/button";
import { toggleTopic, deleteTopic } from "@/actions/topic";
import { cn } from "@/lib/utils";
import { ExternalLink, Trash2 } from "lucide-react";
import type { Topic } from "@/generated/prisma/client";

interface TopicRowProps {
  topic: Topic;
  curriculumId: number;
  phaseId: number;
}

export function TopicRow({ topic, curriculumId, phaseId }: TopicRowProps) {
  const [isPending, startTransition] = useTransition();

  function handleToggle() {
    startTransition(() => toggleTopic(topic.id, curriculumId, phaseId));
  }

  function handleDelete() {
    startTransition(() => deleteTopic(topic.id, curriculumId, phaseId));
  }

  return (
    <div className="flex items-center gap-3 p-2 rounded-md hover:bg-accent/50 group transition-colors">
      <Checkbox
        checked={topic.completed}
        onCheckedChange={handleToggle}
        disabled={isPending}
        className="shrink-0"
      />

      <div className="flex-1 min-w-0">
        <span className={cn(
          "text-sm transition-all",
          topic.completed && "line-through text-muted-foreground"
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
          className="h-6 w-6 opacity-0 group-hover:opacity-100 transition-opacity"
          onClick={handleDelete}
          disabled={isPending}
        >
          <Trash2 className="h-3 w-3 text-destructive" />
        </Button>
      </div>
    </div>
  );
}
