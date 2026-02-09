"use client";

import { useTransition } from "react";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { Button } from "@/components/ui/button";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Bell, Check, X } from "lucide-react";
import { acceptFriendRequest, declineFriendRequest } from "@/actions/friend";
import { toast } from "sonner";
import type { FriendRequest } from "@/types";

interface FriendRequestsPopoverProps {
  requests: FriendRequest[];
}

export function FriendRequestsPopover({ requests }: FriendRequestsPopoverProps) {
  const [isPending, startTransition] = useTransition();

  function handleAccept(id: number) {
    startTransition(async () => {
      try {
        await acceptFriendRequest(id);
        toast.success("Friend request accepted!");
      } catch {
        toast.error("Failed to accept request");
      }
    });
  }

  function handleDecline(id: number) {
    startTransition(async () => {
      try {
        await declineFriendRequest(id);
        toast.success("Friend request declined");
      } catch {
        toast.error("Failed to decline request");
      }
    });
  }

  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button variant="outline" size="icon" className="relative h-9 w-9">
          <Bell className="h-4 w-4" />
          {requests.length > 0 && (
            <span className="absolute -top-1 -right-1 flex h-4 w-4 items-center justify-center rounded-full bg-rose-500 text-[10px] font-bold text-white">
              {requests.length}
            </span>
          )}
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-80 max-w-[calc(100vw-2rem)] p-0">
        <div className="p-3 border-b border-border">
          <h3 className="font-mono text-sm font-semibold">Friend Requests</h3>
        </div>
        {requests.length === 0 ? (
          <div className="p-4 text-center text-sm text-muted-foreground">
            No pending requests
          </div>
        ) : (
          <div className="max-h-64 overflow-y-auto">
            {requests.map((req) => {
              const initials = req.senderName
                .split(" ")
                .map((n) => n[0])
                .join("")
                .slice(0, 2)
                .toUpperCase();

              return (
                <div key={req.id} className="flex items-center gap-3 p-3 border-b border-border last:border-b-0">
                  <Avatar size="default">
                    {req.senderImage && <AvatarImage src={req.senderImage} alt={req.senderName} />}
                    <AvatarFallback>{initials}</AvatarFallback>
                  </Avatar>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium truncate">{req.senderName}</p>
                    <p className="text-xs text-muted-foreground truncate">{req.senderEmail}</p>
                  </div>
                  <div className="flex gap-1">
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-7 w-7 text-emerald-500 hover:text-emerald-500 hover:bg-emerald-500/10"
                      onClick={() => handleAccept(req.id)}
                      disabled={isPending}
                    >
                      <Check className="h-4 w-4" />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-7 w-7 text-muted-foreground hover:text-destructive"
                      onClick={() => handleDecline(req.id)}
                      disabled={isPending}
                    >
                      <X className="h-4 w-4" />
                    </Button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </PopoverContent>
    </Popover>
  );
}
