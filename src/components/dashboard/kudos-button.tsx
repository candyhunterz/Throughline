"use client";

import { useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Heart } from "lucide-react";
import { giveKudos } from "@/actions/friend";
import { toast } from "sonner";
import { cn } from "@/lib/utils";

interface KudosButtonProps {
  activityId: number;
  kudosCount: number;
  hasGivenKudos: boolean;
}

export function KudosButton({ activityId, kudosCount, hasGivenKudos }: KudosButtonProps) {
  const [isPending, startTransition] = useTransition();

  function handleKudos() {
    startTransition(async () => {
      try {
        await giveKudos(activityId);
        toast.success("Kudos sent!");
      } catch (e) {
        toast.error(e instanceof Error ? e.message : "Failed to send kudos");
      }
    });
  }

  return (
    <Button
      variant="ghost"
      size="sm"
      className={cn(
        "gap-1.5 h-8 px-2",
        hasGivenKudos && "text-rose-500 hover:text-rose-500"
      )}
      onClick={handleKudos}
      disabled={isPending || hasGivenKudos}
    >
      <Heart
        className={cn("h-4 w-4", hasGivenKudos && "fill-current")}
      />
      {kudosCount > 0 && <span className="text-xs">{kudosCount}</span>}
    </Button>
  );
}
