"use client";

import { useState } from "react";
import { SortableTopicList } from "./sortable-topic-list";
import { TopicTagFilter } from "./topic-tag-filter";
import type { Topic } from "@/generated/prisma/client";

interface TopicChecklistProps {
  topics: Topic[];
  curriculumId: number;
  phaseId: number;
}

export function TopicChecklist({ topics, curriculumId, phaseId }: TopicChecklistProps) {
  const [activeFilter, setActiveFilter] = useState<string | null>(null);

  const allTags = [...new Set(topics.flatMap((t) => t.tags || []))];
  const hasAnyTags = allTags.length > 0;

  if (topics.length === 0) {
    return (
      <p className="text-sm text-muted-foreground py-4">No topics yet. Add your first topic below.</p>
    );
  }

  return (
    <div>
      {hasAnyTags && (
        <TopicTagFilter selectedTag={activeFilter} onSelectTag={setActiveFilter} />
      )}
      <SortableTopicList
        topics={topics}
        curriculumId={curriculumId}
        phaseId={phaseId}
        activeFilter={activeFilter ?? undefined}
      />
    </div>
  );
}
