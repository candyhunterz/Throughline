"use client";

import { useState, useTransition } from "react";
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
import { reorderPhases } from "@/actions/reorder";
import { PhaseCard } from "./phase-card";
import type { CurriculumWithDetails } from "@/types";
import type { PhaseWithDetails } from "@/types";

interface SortablePhaseListProps {
  curriculum: CurriculumWithDetails;
}

function SortablePhaseItem({
  phase,
  curriculumId,
  curriculumColor,
  isFirst,
  isLast,
}: {
  phase: PhaseWithDetails;
  curriculumId: number;
  curriculumColor: string;
  isFirst: boolean;
  isLast: boolean;
}) {
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: phase.id });

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.5 : 1,
  };

  return (
    <div ref={setNodeRef} style={style} className="flex items-center gap-2">
      <button
        type="button"
        className="cursor-grab active:cursor-grabbing touch-none p-1 text-muted-foreground hover:text-foreground transition-colors shrink-0"
        {...attributes}
        {...listeners}
      >
        <GripVertical className="h-4 w-4" />
      </button>
      <div className="flex-1 min-w-0">
        <PhaseCard
          phase={phase}
          curriculumId={curriculumId}
          curriculumColor={curriculumColor}
          isFirst={isFirst}
          isLast={isLast}
        />
      </div>
    </div>
  );
}

export function SortablePhaseList({ curriculum }: SortablePhaseListProps) {
  const [isPending, startTransition] = useTransition();
  const [orderedPhases, setOrderedPhases] = useState(curriculum.phases);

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

  function handleDragEnd(event: DragEndEvent) {
    const { active, over } = event;

    if (!over || active.id === over.id) return;

    const oldIndex = orderedPhases.findIndex((p) => p.id === active.id);
    const newIndex = orderedPhases.findIndex((p) => p.id === over.id);

    if (oldIndex === -1 || newIndex === -1) return;

    const newOrder = arrayMove(orderedPhases, oldIndex, newIndex);
    setOrderedPhases(newOrder);

    const orderedIds = newOrder.map((p) => p.id);
    startTransition(() => {
      reorderPhases(curriculum.id, orderedIds);
    });
  }

  if (orderedPhases.length === 0) {
    return (
      <div className="text-center py-12 text-muted-foreground">
        <p>No phases yet. Add your first phase below.</p>
      </div>
    );
  }

  return (
    <div className="space-y-3 mb-6">
      <h2 className="font-mono text-lg font-semibold">Phases</h2>
      <DndContext
        sensors={sensors}
        collisionDetection={closestCenter}
        onDragEnd={handleDragEnd}
      >
        <SortableContext
          items={orderedPhases.map((p) => p.id)}
          strategy={verticalListSortingStrategy}
        >
          <div className={`space-y-3 ${isPending ? "opacity-70 pointer-events-none" : ""}`}>
            {orderedPhases.map((phase, index) => (
              <SortablePhaseItem
                key={phase.id}
                phase={phase}
                curriculumId={curriculum.id}
                curriculumColor={curriculum.color}
                isFirst={index === 0}
                isLast={index === orderedPhases.length - 1}
              />
            ))}
          </div>
        </SortableContext>
      </DndContext>
    </div>
  );
}
