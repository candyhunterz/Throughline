"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ArrowLeft, Trash2, Copy, Share2, Eye, EyeOff } from "lucide-react";
import { updateCurriculumStatus, deleteCurriculum, toggleFriendVisibility } from "@/actions/curriculum";
import { duplicateCurriculum } from "@/actions/duplicate";
import { calculateCurrentWeek } from "@/lib/utils";
import { STATUS_COLORS, STATUS_LABELS, CURRICULUM_STATUSES } from "@/lib/constants";
import { toast } from "sonner";
import { ShareDialog } from "./share-dialog";
import type { CurriculumWithDetails } from "@/types";
import Link from "next/link";

interface CurriculumHeaderProps {
  curriculum: CurriculumWithDetails;
}

export function CurriculumHeader({ curriculum }: CurriculumHeaderProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [shareOpen, setShareOpen] = useState(false);
  const currentWeek = calculateCurrentWeek(curriculum.startDate);

  function handleStatusChange(status: string) {
    startTransition(async () => {
      await updateCurriculumStatus(curriculum.id, status);
      toast.success(`Status updated to ${STATUS_LABELS[status]}`);
    });
  }

  function handleDelete() {
    if (!confirm("Delete this curriculum and all its data?")) return;
    startTransition(async () => {
      await deleteCurriculum(curriculum.id);
      toast.success("Curriculum deleted");
      router.push("/");
    });
  }

  function handleToggleVisibility() {
    startTransition(async () => {
      await toggleFriendVisibility(curriculum.id);
      toast.success(
        curriculum.friendVisible ? "Hidden from friends" : "Visible to friends"
      );
    });
  }

  function handleDuplicate() {
    startTransition(async () => {
      try {
        const result = await duplicateCurriculum(curriculum.id);
        toast.success("Curriculum duplicated");
        router.push(`/curriculum/${result.id}`);
      } catch {
        toast.error("Failed to duplicate curriculum");
      }
    });
  }

  return (
    <div className="mb-8">
      <Link href="/" className="text-sm text-muted-foreground hover:text-foreground flex items-center gap-1 mb-4">
        <ArrowLeft className="h-3 w-3" /> Back to dashboard
      </Link>

      <div className="space-y-3">
        <div className="flex items-center gap-3">
          {curriculum.icon && <span className="text-3xl">{curriculum.icon}</span>}
          <div className="min-w-0">
            <h1 className="font-mono text-2xl font-bold tracking-tight truncate">{curriculum.name}</h1>
            {curriculum.description && (
              <p className="text-sm text-muted-foreground mt-1">{curriculum.description}</p>
            )}
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          {currentWeek > 0 && (
            <Badge variant="outline" className="font-mono">Week {currentWeek}</Badge>
          )}
          <Select value={curriculum.status} onValueChange={handleStatusChange} disabled={isPending}>
            <SelectTrigger className="w-32">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {CURRICULUM_STATUSES.map((s) => (
                <SelectItem key={s} value={s}>{STATUS_LABELS[s]}</SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Button
            variant="ghost"
            size="icon"
            onClick={handleToggleVisibility}
            disabled={isPending}
            title={curriculum.friendVisible ? "Visible to friends" : "Hidden from friends"}
          >
            {curriculum.friendVisible ? <Eye className="h-4 w-4" /> : <EyeOff className="h-4 w-4 text-muted-foreground" />}
          </Button>
          <Button variant="ghost" size="icon" onClick={() => setShareOpen(true)} disabled={isPending} title="Share">
            <Share2 className="h-4 w-4" />
          </Button>
          <Button variant="ghost" size="icon" onClick={handleDuplicate} disabled={isPending} title="Duplicate">
            <Copy className="h-4 w-4" />
          </Button>
          <Button variant="ghost" size="icon" onClick={handleDelete} disabled={isPending}>
            <Trash2 className="h-4 w-4 text-destructive" />
          </Button>
        </div>
        <ShareDialog
          open={shareOpen}
          onOpenChange={setShareOpen}
          curriculumId={curriculum.id}
          shareToken={curriculum.shareToken}
        />
      </div>
    </div>
  );
}
