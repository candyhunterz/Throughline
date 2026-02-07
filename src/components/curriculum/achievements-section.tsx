"use client";

import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Plus, X, Pencil, Trash2, ExternalLink } from "lucide-react";
import { createAchievement, updateAchievement, deleteAchievement } from "@/actions/achievement";
import { ACHIEVEMENT_TYPES, ACHIEVEMENT_TYPE_LABELS, ACHIEVEMENT_TYPE_ICONS } from "@/lib/constants";
import { toast } from "sonner";
import type { Achievement, Phase } from "@/generated/prisma/client";

interface AchievementsSectionProps {
  achievements: Achievement[];
  phases: Phase[];
  curriculumId: number;
}

export function AchievementsSection({ achievements, phases, curriculumId }: AchievementsSectionProps) {
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);

  return (
    <div className="space-y-3 mb-6">
      <div className="flex items-center justify-between">
        <h2 className="font-mono text-lg font-semibold">Achievements</h2>
        {!showForm && (
          <Button variant="outline" size="sm" onClick={() => setShowForm(true)}>
            <Plus className="mr-1 h-4 w-4" />
            Add
          </Button>
        )}
      </div>

      {showForm && (
        <AchievementForm
          curriculumId={curriculumId}
          phases={phases}
          onClose={() => setShowForm(false)}
        />
      )}

      {achievements.length === 0 && !showForm ? (
        <p className="text-sm text-muted-foreground py-4 text-center">No achievements yet.</p>
      ) : (
        <div className="space-y-2">
          {achievements.map((achievement) =>
            editingId === achievement.id ? (
              <AchievementForm
                key={achievement.id}
                curriculumId={curriculumId}
                phases={phases}
                achievement={achievement}
                onClose={() => setEditingId(null)}
              />
            ) : (
              <AchievementCard
                key={achievement.id}
                achievement={achievement}
                phases={phases}
                curriculumId={curriculumId}
                onEdit={() => setEditingId(achievement.id)}
              />
            )
          )}
        </div>
      )}
    </div>
  );
}

function AchievementForm({
  curriculumId,
  phases,
  achievement,
  onClose,
}: {
  curriculumId: number;
  phases: Phase[];
  achievement?: Achievement;
  onClose: () => void;
}) {
  const [isPending, startTransition] = useTransition();
  const [type, setType] = useState(achievement?.type ?? "project");
  const [phaseId, setPhaseId] = useState<string>(achievement?.phaseId?.toString() ?? "none");

  const isEditing = !!achievement;

  function handleSubmit(formData: FormData) {
    formData.set("type", type);
    if (phaseId && phaseId !== "none") {
      formData.set("phaseId", phaseId);
    }

    startTransition(async () => {
      try {
        if (isEditing) {
          await updateAchievement(achievement.id, curriculumId, formData);
          toast.success("Achievement updated");
        } else {
          await createAchievement(curriculumId, formData);
          toast.success("Achievement added");
        }
        onClose();
      } catch {
        toast.error(isEditing ? "Failed to update achievement" : "Failed to add achievement");
      }
    });
  }

  const dateDefault = achievement?.date
    ? new Date(achievement.date).toISOString().split("T")[0]
    : new Date().toISOString().split("T")[0];

  return (
    <Card className="p-4">
      <div className="flex items-center justify-between mb-4">
        <h3 className="font-mono text-sm font-semibold">
          {isEditing ? "Edit Achievement" : "New Achievement"}
        </h3>
        <Button variant="ghost" size="icon" className="h-6 w-6" onClick={onClose}>
          <X className="h-4 w-4" />
        </Button>
      </div>

      <form action={handleSubmit} className="space-y-3">
        <div className="space-y-1.5">
          <Label htmlFor="achievement-title">Title</Label>
          <Input
            id="achievement-title"
            name="title"
            placeholder="e.g. Built a REST API"
            defaultValue={achievement?.title ?? ""}
            required
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="space-y-1.5">
            <Label>Type</Label>
            <Select value={type} onValueChange={setType}>
              <SelectTrigger className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {ACHIEVEMENT_TYPES.map((t) => (
                  <SelectItem key={t} value={t}>
                    {ACHIEVEMENT_TYPE_ICONS[t]} {ACHIEVEMENT_TYPE_LABELS[t]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="achievement-date">Date</Label>
            <Input
              id="achievement-date"
              name="date"
              type="date"
              defaultValue={dateDefault}
            />
          </div>
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="achievement-url">URL (optional)</Label>
          <Input
            id="achievement-url"
            name="url"
            type="url"
            placeholder="https://..."
            defaultValue={achievement?.url ?? ""}
          />
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="achievement-desc">Description (optional)</Label>
          <Textarea
            id="achievement-desc"
            name="description"
            placeholder="Brief description"
            rows={2}
            defaultValue={achievement?.description ?? ""}
          />
        </div>

        {phases.length > 0 && (
          <div className="space-y-1.5">
            <Label>Phase (optional)</Label>
            <Select value={phaseId} onValueChange={setPhaseId}>
              <SelectTrigger className="w-full">
                <SelectValue placeholder="No phase" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="none">No phase</SelectItem>
                {phases.map((p) => (
                  <SelectItem key={p.id} value={p.id.toString()}>
                    {p.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        )}

        <div className="flex gap-2 justify-end">
          <Button type="button" variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" disabled={isPending}>
            {isPending ? (isEditing ? "Saving..." : "Adding...") : isEditing ? "Save" : "Add Achievement"}
          </Button>
        </div>
      </form>
    </Card>
  );
}

function AchievementCard({
  achievement,
  phases,
  curriculumId,
  onEdit,
}: {
  achievement: Achievement;
  phases: Phase[];
  curriculumId: number;
  onEdit: () => void;
}) {
  const [isPending, startTransition] = useTransition();

  const phase = achievement.phaseId ? phases.find((p) => p.id === achievement.phaseId) : null;
  const icon = ACHIEVEMENT_TYPE_ICONS[achievement.type] ?? ACHIEVEMENT_TYPE_ICONS.other;
  const label = ACHIEVEMENT_TYPE_LABELS[achievement.type] ?? ACHIEVEMENT_TYPE_LABELS.other;

  function handleDelete() {
    startTransition(async () => {
      try {
        await deleteAchievement(achievement.id, curriculumId);
        toast.success("Achievement deleted");
      } catch {
        toast.error("Failed to delete achievement");
      }
    });
  }

  return (
    <Card className="p-4 group">
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-start gap-3 min-w-0">
          <span className="text-xl leading-none mt-0.5 shrink-0">{icon}</span>
          <div className="min-w-0 space-y-1">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="font-medium text-sm">{achievement.title}</span>
              <Badge variant="outline" className="text-xs">{label}</Badge>
            </div>
            {achievement.url && (
              <a
                href={achievement.url}
                target="_blank"
                rel="noopener noreferrer"
                className="text-xs text-blue-400 hover:underline inline-flex items-center gap-1"
              >
                {achievement.url}
                <ExternalLink className="h-3 w-3" />
              </a>
            )}
            {achievement.description && (
              <p className="text-xs text-muted-foreground">{achievement.description}</p>
            )}
            <div className="flex items-center gap-2 text-xs text-muted-foreground">
              <span>{new Date(achievement.date).toLocaleDateString()}</span>
              {phase && (
                <>
                  <span>&middot;</span>
                  <span>{phase.name}</span>
                </>
              )}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity shrink-0">
          <Button variant="ghost" size="icon" className="h-7 w-7" onClick={onEdit}>
            <Pencil className="h-3.5 w-3.5" />
          </Button>
          <Button
            variant="ghost"
            size="icon"
            className="h-7 w-7 text-destructive"
            onClick={handleDelete}
            disabled={isPending}
          >
            <Trash2 className="h-3.5 w-3.5" />
          </Button>
        </div>
      </div>
    </Card>
  );
}
