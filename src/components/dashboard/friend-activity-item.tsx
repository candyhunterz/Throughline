"use client";

import Link from "next/link";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { KudosButton } from "@/components/dashboard/kudos-button";
import { ACTIVITY_TYPE_LABELS } from "@/lib/constants";
import { formatDistanceToNow } from "date-fns";
import type { FriendActivityItem } from "@/types";

interface FriendActivityItemCardProps {
  activity: FriendActivityItem;
}

export function FriendActivityItemCard({ activity }: FriendActivityItemCardProps) {
  const initials = activity.userName
    .split(" ")
    .map((n) => n[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();

  const label = ACTIVITY_TYPE_LABELS[activity.type] || "did something in";

  return (
    <Link href={`/friend/${activity.userId}`} className="flex items-start gap-3 py-3 rounded-md hover:bg-accent/50 active:bg-accent/70 transition-colors -mx-2 px-2">
      <Avatar size="default" className="shrink-0">
        {activity.userImage && <AvatarImage src={activity.userImage} alt={activity.userName} />}
        <AvatarFallback>{initials}</AvatarFallback>
      </Avatar>

      <div className="flex-1 min-w-0">
        <p className="text-sm leading-relaxed">
          <span className="font-medium">{activity.userName}</span>{" "}
          <span className="text-muted-foreground">{label}</span>{" "}
          <span className="font-medium">&lsquo;{activity.targetName}&rsquo;</span>{" "}
          <span className="text-muted-foreground">in</span>{" "}
          <span className="font-medium">
            {activity.curriculumIcon && `${activity.curriculumIcon} `}
            {activity.curriculumName}
          </span>
        </p>
        <p className="text-xs text-muted-foreground mt-0.5">
          {formatDistanceToNow(new Date(activity.createdAt), { addSuffix: true })}
        </p>
      </div>

      <div onClick={(e) => { e.preventDefault(); e.stopPropagation(); }}>
        <KudosButton
          activityId={activity.id}
          kudosCount={activity.kudosCount}
          hasGivenKudos={activity.hasGivenKudos}
        />
      </div>
    </Link>
  );
}
