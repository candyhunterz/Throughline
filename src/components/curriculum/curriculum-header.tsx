"use client";

import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ArrowLeft, Trash2 } from "lucide-react";
import { updateCurriculumStatus, deleteCurriculum } from "@/actions/curriculum";
import { calculateCurrentWeek } from "@/lib/utils";
import { STATUS_COLORS, STATUS_LABELS, CURRICULUM_STATUSES } from "@/lib/constants";
import { toast } from "sonner";
import type { CurriculumWithDetails } from "@/types";
import Link from "next/link";

interface CurriculumHeaderProps {
  curriculum: CurriculumWithDetails;
}

export function CurriculumHeader({ curriculum }: CurriculumHeaderProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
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

  return (
    <div className="mb-8">
      <Link href="/" className="text-sm text-muted-foreground hover:text-foreground flex items-center gap-1 mb-4">
        <ArrowLeft className="h-3 w-3" /> Back to dashboard
      </Link>

      <div className="flex items-start justify-between gap-4">
        <div className="flex items-center gap-3">
          {curriculum.icon && <span className="text-3xl">{curriculum.icon}</span>}
          <div>
            <h1 className="font-mono text-2xl font-bold tracking-tight">{curriculum.name}</h1>
            {curriculum.description && (
              <p className="text-sm text-muted-foreground mt-1">{curriculum.description}</p>
            )}
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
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
          <Button variant="ghost" size="icon" onClick={handleDelete} disabled={isPending}>
            <Trash2 className="h-4 w-4 text-destructive" />
          </Button>
        </div>
      </div>
    </div>
  );
}
