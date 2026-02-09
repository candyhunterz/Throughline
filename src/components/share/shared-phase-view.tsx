"use client";

import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { Separator } from "@/components/ui/separator";
import { ArrowLeft, Flag, Clock, ExternalLink, Pin } from "lucide-react";
import { STATUS_COLORS, STATUS_LABELS, TAG_COLORS } from "@/lib/constants";
import { cn, formatMinutesToHours } from "@/lib/utils";
import { format } from "date-fns";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import type { PhaseWithDetails } from "@/types";

interface SharedPhaseViewProps {
  phase: PhaseWithDetails;
  token?: string;
  backHref?: string;
  curriculumName: string;
  curriculumColor: string;
}

export function SharedPhaseView({ phase, token, backHref, curriculumName, curriculumColor }: SharedPhaseViewProps) {
  const totalMinutes = phase.timeLogs.reduce((sum, log) => sum + log.minutes, 0);
  const backLink = backHref ?? `/share/${token}`;

  return (
    <div>
      {/* Header */}
      <div className="mb-8">
        <Link
          href={backLink}
          className="text-sm text-muted-foreground hover:text-foreground flex items-center gap-1 mb-4"
        >
          <ArrowLeft className="h-3 w-3" />
          Back to {curriculumName}
        </Link>

        <div className="space-y-3">
          <div>
            <div className="flex items-center gap-2 mb-1">
              <span
                className="inline-block w-3 h-3 rounded-full"
                style={{ backgroundColor: curriculumColor }}
              />
              <span className="font-mono text-xs text-muted-foreground">Phase {phase.phaseNumber}</span>
            </div>
            <h1 className="font-mono text-2xl font-bold tracking-tight">{phase.name}</h1>
            {phase.description && (
              <p className="text-sm text-muted-foreground mt-1">{phase.description}</p>
            )}
            <p className="text-xs text-muted-foreground mt-1 font-mono">
              Weeks {phase.weekStart}–{phase.weekEnd} · {phase.estimatedHours}h estimated
            </p>
          </div>

          <Badge variant="outline" className={STATUS_COLORS[phase.status]}>
            {STATUS_LABELS[phase.status]}
          </Badge>
        </div>

        {phase.checkpoint && (
          <div className="mt-4 rounded-lg border border-primary/20 bg-primary/5 p-4 flex items-start gap-3">
            <Flag className="h-5 w-5 text-primary shrink-0 mt-0.5" />
            <div>
              <p className="text-xs font-mono text-primary mb-1">Checkpoint</p>
              <p className="text-sm">{phase.checkpoint}</p>
            </div>
          </div>
        )}
      </div>

      <div className="space-y-8">
        {/* Topics */}
        <section>
          <h2 className="font-mono text-lg font-semibold mb-4">Topics</h2>
          {phase.topics.length === 0 ? (
            <p className="text-sm text-muted-foreground">No topics yet.</p>
          ) : (
            <div className="space-y-1">
              {phase.topics.map((topic) => (
                <div key={topic.id} className="flex items-center gap-3 p-2 rounded-md">
                  <div className={cn(
                    "w-2 h-2 rounded-full shrink-0",
                    topic.completed ? "bg-primary" : "bg-muted-foreground/30"
                  )} />
                  <div className="flex-1 min-w-0">
                    <span className={cn(
                      "text-sm",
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
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        <Separator />

        {/* Time Logs */}
        <section>
          <div className="flex items-center gap-2 mb-4">
            <h2 className="font-mono text-lg font-semibold">Time Logs</h2>
            <span className="text-sm text-muted-foreground">({formatMinutesToHours(totalMinutes)} total)</span>
          </div>

          {phase.timeLogs.length === 0 ? (
            <p className="text-sm text-muted-foreground">No time logged yet.</p>
          ) : (
            <div className="space-y-1">
              {phase.timeLogs.map((log) => (
                <div key={log.id} className="flex items-center gap-2 sm:gap-3 p-2 rounded-md text-sm flex-wrap sm:flex-nowrap">
                  <Clock className="h-3.5 w-3.5 text-muted-foreground shrink-0 hidden sm:block" />
                  <span className="font-mono text-primary font-medium shrink-0">{formatMinutesToHours(log.minutes)}</span>
                  <span className="text-muted-foreground shrink-0">
                    {format(new Date(log.date), "MMM d")}
                    <span className="hidden sm:inline">{format(new Date(log.date), ", yyyy")}</span>
                  </span>
                  {log.description && (
                    <span className="text-muted-foreground truncate flex-1 min-w-0">— {log.description}</span>
                  )}
                </div>
              ))}
            </div>
          )}
        </section>

        <Separator />

        {/* Notes */}
        <section>
          <h2 className="font-mono text-lg font-semibold mb-4">Notes</h2>

          {phase.notes.length === 0 ? (
            <p className="text-sm text-muted-foreground">No notes yet.</p>
          ) : (
            <div className="space-y-3">
              {phase.notes.map((note) => (
                <Card key={note.id} className={`p-4 ${note.pinned ? "border-primary/30 bg-primary/5" : ""}`}>
                  <div className="prose prose-sm prose-invert max-w-none mb-2 overflow-x-auto">
                    <ReactMarkdown remarkPlugins={[remarkGfm]}>{note.content}</ReactMarkdown>
                  </div>
                  <div className="flex items-center gap-2">
                    {note.pinned && <Pin className="h-3 w-3 text-primary" />}
                    <span className="text-xs text-muted-foreground">
                      {format(new Date(note.createdAt), "MMM d, yyyy 'at' h:mm a")}
                    </span>
                  </div>
                </Card>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
