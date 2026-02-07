"use client";

import { cn } from "@/lib/utils";
import { TOPIC_TAGS, TAG_COLORS } from "@/lib/constants";

interface TopicTagSelectProps {
  selectedTags: string[];
  onChange: (tags: string[]) => void;
}

export function TopicTagSelect({ selectedTags, onChange }: TopicTagSelectProps) {
  function handleToggle(tag: string) {
    if (selectedTags.includes(tag)) {
      onChange(selectedTags.filter((t) => t !== tag));
    } else {
      onChange([...selectedTags, tag]);
    }
  }

  return (
    <div className="flex flex-wrap gap-1.5">
      {TOPIC_TAGS.map((tag) => {
        const colors = TAG_COLORS[tag];
        const isSelected = selectedTags.includes(tag);

        return (
          <button
            key={tag}
            type="button"
            onClick={() => handleToggle(tag)}
            className={cn(
              "inline-flex items-center rounded-full border px-2.5 py-1 text-xs font-medium transition-all",
              "hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
              isSelected
                ? `${colors.bg} ${colors.text} ${colors.border}`
                : "border-border text-muted-foreground hover:text-foreground hover:border-foreground/30 bg-transparent"
            )}
          >
            {isSelected && (
              <svg
                className="mr-1 h-3 w-3"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth={3}
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <polyline points="20 6 9 17 4 12" />
              </svg>
            )}
            {tag}
          </button>
        );
      })}
    </div>
  );
}
