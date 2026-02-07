"use client";

import { TopicRow } from "./topic-row";
import type { Topic } from "@/generated/prisma/client";

interface TopicChecklistProps {
  topics: Topic[];
  curriculumId: number;
  phaseId: number;
}

export function TopicChecklist({ topics, curriculumId, phaseId }: TopicChecklistProps) {
  if (topics.length === 0) {
    return (
      <p className="text-sm text-muted-foreground py-4">No topics yet. Add your first topic below.</p>
    );
  }

  return (
    <div className="space-y-1 mb-4">
      {topics.map((topic) => (
        <TopicRow
          key={topic.id}
          topic={topic}
          curriculumId={curriculumId}
          phaseId={phaseId}
        />
      ))}
    </div>
  );
}
