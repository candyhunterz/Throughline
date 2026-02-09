"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Users, UserMinus } from "lucide-react";
import { removeFriend } from "@/actions/friend";
import { toast } from "sonner";
import type { FriendListItem } from "@/types";
import { formatDistanceToNow } from "date-fns";

interface FriendsListDialogProps {
  friends: FriendListItem[];
}

export function FriendsListDialog({ friends }: FriendsListDialogProps) {
  const [open, setOpen] = useState(false);
  const [isPending, startTransition] = useTransition();

  function handleRemove(friendshipId: number, name: string) {
    startTransition(async () => {
      try {
        await removeFriend(friendshipId);
        toast.success(`Removed ${name} from friends`);
      } catch {
        toast.error("Failed to remove friend");
      }
    });
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="outline" size="sm">
          <Users className="mr-2 h-4 w-4" />
          Friends{friends.length > 0 && ` (${friends.length})`}
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-sm">
        <DialogHeader>
          <DialogTitle className="font-mono">Friends</DialogTitle>
        </DialogHeader>

        {friends.length === 0 ? (
          <div className="text-center py-6 text-sm text-muted-foreground">
            No friends yet. Add some friends to get started!
          </div>
        ) : (
          <div className="max-h-80 overflow-y-auto -mx-1">
            {friends.map((friend) => {
              const initials = friend.name
                .split(" ")
                .map((n) => n[0])
                .join("")
                .slice(0, 2)
                .toUpperCase();

              return (
                <div key={friend.friendshipId} className="flex items-center gap-3 px-1 py-2.5">
                  <Link
                    href={`/friend/${friend.userId}`}
                    onClick={() => setOpen(false)}
                    className="flex items-center gap-3 flex-1 min-w-0 hover:opacity-80 transition-opacity"
                  >
                    <Avatar size="default">
                      {friend.image && <AvatarImage src={friend.image} alt={friend.name} />}
                      <AvatarFallback>{initials}</AvatarFallback>
                    </Avatar>
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-medium truncate">{friend.name}</p>
                      <p className="text-xs text-muted-foreground">
                        Friends {formatDistanceToNow(new Date(friend.friendsSince), { addSuffix: true })}
                      </p>
                    </div>
                  </Link>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-8 w-8 text-muted-foreground hover:text-destructive shrink-0"
                    onClick={() => handleRemove(friend.friendshipId, friend.name)}
                    disabled={isPending}
                  >
                    <UserMinus className="h-4 w-4" />
                  </Button>
                </div>
              );
            })}
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
