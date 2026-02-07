"use client";

import { useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { ExternalLink, Check } from "lucide-react";
import { cn } from "@/lib/utils";
import type { ResourceEntry } from "@/types";

interface ResourceListProps {
  resources: ResourceEntry[];
  curriculums: { id: number; name: string; color: string }[];
}

export function ResourceList({ resources, curriculums }: ResourceListProps) {
  const [selectedCurriculum, setSelectedCurriculum] = useState<number | null>(null);

  const filtered = selectedCurriculum
    ? resources.filter((r) => r.curriculumId === selectedCurriculum)
    : resources;

  // Group by curriculum then phase
  const grouped = filtered.reduce<Record<string, Record<string, ResourceEntry[]>>>((acc, r) => {
    const cKey = `${r.curriculumId}:${r.curriculumName}`;
    const pKey = `${r.phaseId}:${r.phaseName}`;
    if (!acc[cKey]) acc[cKey] = {};
    if (!acc[cKey][pKey]) acc[cKey][pKey] = [];
    acc[cKey][pKey].push(r);
    return acc;
  }, {});

  if (resources.length === 0) {
    return (
      <p className="text-center text-muted-foreground py-12">
        No resources found. Add courses and resources to your topics.
      </p>
    );
  }

  return (
    <div>
      {/* Filter tabs */}
      <div className="flex flex-wrap gap-2 mb-6">
        <button
          onClick={() => setSelectedCurriculum(null)}
          className={cn(
            "rounded-full px-3 py-1 text-xs font-medium border transition-colors",
            selectedCurriculum === null
              ? "bg-primary text-primary-foreground border-primary"
              : "border-border text-muted-foreground hover:text-foreground"
          )}
        >
          All
        </button>
        {curriculums.map((c) => (
          <button
            key={c.id}
            onClick={() => setSelectedCurriculum(c.id)}
            className={cn(
              "inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-medium border transition-colors",
              selectedCurriculum === c.id ? "opacity-100" : "opacity-60 hover:opacity-100"
            )}
            style={{
              borderColor: c.color,
              color: selectedCurriculum === c.id ? c.color : undefined,
            }}
          >
            <span className="w-2 h-2 rounded-full" style={{ backgroundColor: c.color }} />
            {c.name}
          </button>
        ))}
      </div>

      {/* Resource list */}
      <div className="space-y-8">
        {Object.entries(grouped).map(([cKey, phases]) => {
          const [, curriculumName] = cKey.split(":");
          const color = resources.find((r) => r.curriculumName === curriculumName)?.curriculumColor;

          return (
            <div key={cKey}>
              <div className="flex items-center gap-2 mb-4">
                <span className="w-3 h-3 rounded-full" style={{ backgroundColor: color }} />
                <h3 className="font-mono font-semibold">{curriculumName}</h3>
              </div>

              <div className="space-y-4 pl-5">
                {Object.entries(phases).map(([pKey, items]) => {
                  const [, phaseName] = pKey.split(":");
                  return (
                    <div key={pKey}>
                      <h4 className="text-sm font-medium text-muted-foreground mb-2">{phaseName}</h4>
                      <div className="space-y-1">
                        {items.map((item) => (
                          <div
                            key={item.topicId}
                            className="flex items-center gap-3 p-2 rounded-md hover:bg-accent/50 text-sm"
                          >
                            {item.completed ? (
                              <Check className="h-3.5 w-3.5 text-primary shrink-0" />
                            ) : (
                              <div className="h-3.5 w-3.5 rounded-full border border-muted-foreground/30 shrink-0" />
                            )}
                            <span className={cn(
                              "flex-1",
                              item.completed && "text-muted-foreground line-through"
                            )}>
                              {item.courseName || item.topicName}
                            </span>
                            {item.resourceUrl && (
                              <a
                                href={item.resourceUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="text-primary hover:underline inline-flex items-center gap-1 text-xs shrink-0"
                              >
                                Link <ExternalLink className="h-3 w-3" />
                              </a>
                            )}
                            {item.cost != null && item.cost > 0 && (
                              <span className="text-xs text-muted-foreground shrink-0">
                                ${item.cost}
                              </span>
                            )}
                          </div>
                        ))}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
