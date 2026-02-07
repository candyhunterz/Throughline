"use client";

import { cn } from "@/lib/utils";
import { TOPIC_TAGS, TAG_COLORS } from "@/lib/constants";

interface TopicTagFilterProps {
  selectedTag: string | null;
  onSelectTag: (tag: string | null) => void;
}

export function TopicTagFilter({ selectedTag, onSelectTag }: TopicTagFilterProps) {
  function handleClick(tag: string) {
    if (selectedTag === tag) {
      onSelectTag(null);
    } else {
      onSelectTag(tag);
    }
  }

  return (
    <div className="flex flex-wrap gap-1.5">
      {TOPIC_TAGS.map((tag) => {
        const colors = TAG_COLORS[tag];
        const isActive = selectedTag === tag;

        return (
          <button
            key={tag}
            type="button"
            onClick={() => handleClick(tag)}
            className={cn(
              "inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium transition-all",
              "hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
              isActive
                ? `${colors.bg} ${colors.text} ${colors.border} ring-1 ring-current/20`
                : "border-border text-muted-foreground hover:text-foreground hover:border-foreground/30"
            )}
          >
            {tag}
          </button>
        );
      })}
    </div>
  );
}
