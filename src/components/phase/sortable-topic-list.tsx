"use client";

import { useEffect, useState, useTransition } from "react";
import {
  DndContext,
  closestCenter,
  KeyboardSensor,
  PointerSensor,
  TouchSensor,
  useSensor,
  useSensors,
  type DragEndEvent,
} from "@dnd-kit/core";
import {
  SortableContext,
  sortableKeyboardCoordinates,
  verticalListSortingStrategy,
  useSortable,
  arrayMove,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { GripVertical } from "lucide-react";
import { reorderTopics } from "@/actions/reorder";
import { TopicRow } from "./topic-row";
import type { Topic } from "@/generated/prisma/client";

interface SortableTopicListProps {
  topics: Topic[];
  curriculumId: number;
  phaseId: number;
  activeFilter?: string;
}

function SortableTopicItem({
  topic,
  curriculumId,
  phaseId,
}: {
  topic: Topic;
  curriculumId: number;
  phaseId: number;
}) {
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: topic.id });

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.5 : 1,
  };

  return (
    <div ref={setNodeRef} style={style} className="flex items-center gap-1">
      <button
        type="button"
        className="cursor-grab active:cursor-grabbing touch-none p-1 text-muted-foreground hover:text-foreground transition-colors shrink-0"
        {...attributes}
        {...listeners}
      >
        <GripVertical className="h-4 w-4" />
      </button>
      <div className="flex-1 min-w-0">
        <TopicRow topic={topic} curriculumId={curriculumId} phaseId={phaseId} />
      </div>
    </div>
  );
}

export function SortableTopicList({
  topics,
  curriculumId,
  phaseId,
  activeFilter,
}: SortableTopicListProps) {
  const [isPending, startTransition] = useTransition();
  const [orderedTopics, setOrderedTopics] = useState(topics);

  useEffect(() => {
    setOrderedTopics(topics);
  }, [topics]);

  const sensors = useSensors(
    useSensor(PointerSensor, {
      activationConstraint: { distance: 5 },
    }),
    useSensor(TouchSensor, {
      activationConstraint: { delay: 200, tolerance: 5 },
    }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    })
  );

  // Filter topics by active tag if set
  const filteredTopics = activeFilter
    ? orderedTopics.filter((t) => t.tags.includes(activeFilter))
    : orderedTopics;

  function handleDragEnd(event: DragEndEvent) {
    const { active, over } = event;

    if (!over || active.id === over.id) return;

    const oldIndex = orderedTopics.findIndex((t) => t.id === active.id);
    const newIndex = orderedTopics.findIndex((t) => t.id === over.id);

    if (oldIndex === -1 || newIndex === -1) return;

    const newOrder = arrayMove(orderedTopics, oldIndex, newIndex);
    setOrderedTopics(newOrder);

    const orderedIds = newOrder.map((t) => t.id);
    startTransition(() => {
      reorderTopics(phaseId, curriculumId, orderedIds);
    });
  }

  if (filteredTopics.length === 0) {
    return (
      <p className="text-sm text-muted-foreground py-4">
        {activeFilter ? "No topics match this filter." : "No topics yet. Add your first topic below."}
      </p>
    );
  }

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={closestCenter}
      onDragEnd={handleDragEnd}
    >
      <SortableContext
        items={filteredTopics.map((t) => t.id)}
        strategy={verticalListSortingStrategy}
      >
        <div className={`space-y-1 mb-4 ${isPending ? "opacity-70 pointer-events-none" : ""}`}>
          {filteredTopics.map((topic) => (
            <SortableTopicItem
              key={topic.id}
              topic={topic}
              curriculumId={curriculumId}
              phaseId={phaseId}
            />
          ))}
        </div>
      </SortableContext>
    </DndContext>
  );
}
