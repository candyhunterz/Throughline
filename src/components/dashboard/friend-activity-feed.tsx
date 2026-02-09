"use client";

import { FriendActivityItemCard } from "@/components/dashboard/friend-activity-item";
import { Users } from "lucide-react";
import type { FriendActivityItem } from "@/types";

interface FriendActivityFeedProps {
  activities: FriendActivityItem[];
}

export function FriendActivityFeed({ activities }: FriendActivityFeedProps) {
  if (activities.length === 0) {
    return (
      <div className="rounded-lg border border-border bg-card p-4 sm:p-6">
        <h2 className="font-mono text-lg font-semibold mb-4">Friend Activity</h2>
        <div className="flex flex-col items-center justify-center py-8 text-center">
          <div className="rounded-full bg-primary/10 p-3 mb-3">
            <Users className="h-6 w-6 text-primary" />
          </div>
          <p className="text-sm text-muted-foreground mb-1">No friend activity yet</p>
          <p className="text-xs text-muted-foreground">
            Add friends to see their learning progress here
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="rounded-lg border border-border bg-card p-4 sm:p-6">
      <h2 className="font-mono text-lg font-semibold mb-2">Friend Activity</h2>
      <div className="divide-y divide-border max-h-96 overflow-y-auto">
        {activities.map((activity) => (
          <FriendActivityItemCard key={activity.id} activity={activity} />
        ))}
      </div>
    </div>
  );
}
