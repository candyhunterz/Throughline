"use client";

import Link from "next/link";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { Button } from "@/components/ui/button";
import { ArrowLeft, Calendar, Users, BookOpen } from "lucide-react";
import { formatMinutesToHours } from "@/lib/utils";
import { STATUS_COLORS, STATUS_LABELS } from "@/lib/constants";
import { formatDistanceToNow } from "date-fns";
import type { FriendProfile } from "@/types";

interface FriendProfileViewProps {
  profile: FriendProfile;
}

export function FriendProfileView({ profile }: FriendProfileViewProps) {
  const initials = profile.name
    .split(" ")
    .map((n) => n[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();

  return (
    <div>
      <Link href="/">
        <Button variant="ghost" size="sm" className="mb-6">
          <ArrowLeft className="mr-2 h-4 w-4" />
          Back to Dashboard
        </Button>
      </Link>

      <div className="flex items-center gap-4 mb-8">
        <Avatar className="h-16 w-16 text-xl">
          {profile.image && <AvatarImage src={profile.image} alt={profile.name} />}
          <AvatarFallback className="text-lg">{initials}</AvatarFallback>
        </Avatar>
        <div>
          <h1 className="font-mono text-2xl font-bold tracking-tight">{profile.name}</h1>
          <div className="flex items-center gap-4 mt-1 text-sm text-muted-foreground">
            <span className="flex items-center gap-1">
              <Users className="h-3.5 w-3.5" />
              Friends {formatDistanceToNow(new Date(profile.friendsSince), { addSuffix: true })}
            </span>
            <span className="flex items-center gap-1">
              <Calendar className="h-3.5 w-3.5" />
              Joined {formatDistanceToNow(new Date(profile.joinedAt), { addSuffix: true })}
            </span>
          </div>
        </div>
      </div>

      <div className="space-y-4">
        <div className="flex items-center gap-2">
          <BookOpen className="h-5 w-5 text-primary" />
          <h2 className="font-mono text-lg font-semibold">
            Curriculums
            {profile.curriculums.length > 0 && (
              <span className="text-muted-foreground font-normal ml-2">({profile.curriculums.length})</span>
            )}
          </h2>
        </div>

        {profile.curriculums.length === 0 ? (
          <div className="text-center py-12 text-muted-foreground">
            <p className="text-sm">No visible curriculums</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {profile.curriculums.map((curriculum) => {
              const completedPhases = curriculum.phases.filter((p) => p.status === "complete").length;
              const totalPhases = curriculum.phases.length;
              const progressPercent = totalPhases > 0 ? (completedPhases / totalPhases) * 100 : 0;
              const totalMinutes = curriculum.timeLogs.reduce((sum, log) => sum + log.minutes, 0);
              const totalEstimated = curriculum.phases.reduce((sum, p) => sum + (p.estimatedHours ?? 0), 0);
              const completedTopics = curriculum.phases.reduce(
                (sum, p) => sum + p.topics.filter((t) => t.completed).length, 0
              );
              const totalTopics = curriculum.phases.reduce((sum, p) => sum + p.topics.length, 0);

              const inner = (
                <Card className={`p-5 relative overflow-hidden ${curriculum.shareToken ? "hover:bg-accent/50 transition-colors cursor-pointer group" : ""}`}>
                  <div
                    className="absolute top-0 left-0 w-1 h-full"
                    style={{ backgroundColor: curriculum.color }}
                  />
                  <div className="pl-3">
                    <div className="flex items-start justify-between mb-3">
                      <div className="flex items-center gap-2">
                        {curriculum.icon && (
                          <span className="text-lg">{curriculum.icon}</span>
                        )}
                        <h3 className={`font-mono font-semibold text-sm ${curriculum.shareToken ? "group-hover:text-primary transition-colors" : ""}`}>
                          {curriculum.name}
                        </h3>
                      </div>
                      <Badge variant="outline" className={STATUS_COLORS[curriculum.status]}>
                        {STATUS_LABELS[curriculum.status]}
                      </Badge>
                    </div>

                    {curriculum.description && (
                      <p className="text-xs text-muted-foreground mb-3 line-clamp-2">{curriculum.description}</p>
                    )}

                    <div className="space-y-3">
                      <div>
                        <div className="flex justify-between text-xs text-muted-foreground mb-1">
                          <span>{completedPhases}/{totalPhases} phases</span>
                          <span>{Math.round(progressPercent)}%</span>
                        </div>
                        <Progress value={progressPercent} className="h-1.5" />
                      </div>

                      <div className="flex items-center justify-between text-xs text-muted-foreground">
                        <span>{formatMinutesToHours(totalMinutes)} / {totalEstimated}h logged</span>
                        <span>{completedTopics}/{totalTopics} topics</span>
                      </div>
                    </div>
                  </div>
                </Card>
              );

              if (curriculum.shareToken) {
                return (
                  <Link key={curriculum.id} href={`/share/${curriculum.shareToken}`}>
                    {inner}
                  </Link>
                );
              }

              return <div key={curriculum.id}>{inner}</div>;
            })}
          </div>
        )}
      </div>
    </div>
  );
}
