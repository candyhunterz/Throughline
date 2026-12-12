"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Separator } from "@/components/ui/separator";
import { Plus } from "lucide-react";
import { createCurriculum, createCurriculumFromTemplate } from "@/actions/curriculum";
import { TemplateBrowser } from "./template-browser";
import { JsonTemplateImport } from "./json-template-import";
import { toast } from "sonner";

const PRESET_COLORS = [
  "#14b8a6", "#3b82f6", "#8b5cf6", "#ec4899",
  "#f59e0b", "#10b981", "#ef4444", "#6366f1",
];

const COLOR_NAMES: Record<string, string> = {
  "#14b8a6": "Teal",
  "#3b82f6": "Blue",
  "#8b5cf6": "Violet",
  "#ec4899": "Pink",
  "#f59e0b": "Amber",
  "#10b981": "Green",
  "#ef4444": "Red",
  "#6366f1": "Indigo",
};

export function NewCurriculumDialog() {
  const [open, setOpen] = useState(false);
  const [isPending, startTransition] = useTransition();
  const router = useRouter();
  const [selectedColor, setSelectedColor] = useState(PRESET_COLORS[0]);
  function handleSubmit(formData: FormData) {
    formData.set("color", selectedColor);
    startTransition(async () => {
      try {
        const result = await createCurriculum(formData);
        toast.success("Curriculum created");
        setOpen(false);
        router.push(`/curriculum/${result.id}`);
      } catch {
        toast.error("Failed to create curriculum");
      }
    });
  }

  function handleTemplate(templateData: Parameters<typeof createCurriculumFromTemplate>[0]) {
    startTransition(async () => {
      try {
        const result = await createCurriculumFromTemplate(templateData);
        toast.success(`${templateData.name} curriculum created from template`);
        setOpen(false);
        router.push(`/curriculum/${result.id}`);
      } catch {
        toast.error("Failed to create from template");
      }
    });
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button>
          <Plus className="mr-2 h-4 w-4" />
          New Curriculum
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-lg max-h-[85vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="font-mono">New Curriculum</DialogTitle>
        </DialogHeader>

        <div className="space-y-4">
          <TemplateBrowser onSelectTemplate={handleTemplate} disabled={isPending} />

          <div className="relative">
            <Separator />
            <span className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 bg-background px-2 text-xs text-muted-foreground">
              or import JSON
            </span>
          </div>

          <JsonTemplateImport
            onImport={handleTemplate}
            disabled={isPending}
          />

          <div className="relative">
            <Separator />
            <span className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 bg-background px-2 text-xs text-muted-foreground">
              or create from scratch
            </span>
          </div>

          <form action={handleSubmit} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="name">Name</Label>
              <Input id="name" name="name" placeholder="e.g. Japanese N3" required />
            </div>

            <div className="space-y-2">
              <Label htmlFor="description">Description</Label>
              <Textarea id="description" name="description" placeholder="What will you learn?" rows={2} />
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label htmlFor="icon">Icon</Label>
                <Input id="icon" name="icon" placeholder="&#127919;" maxLength={4} />
              </div>
              <div className="space-y-2">
                <Label id="new-curriculum-color-label">Color</Label>
                <div className="flex flex-wrap gap-2" role="group" aria-labelledby="new-curriculum-color-label">
                  {PRESET_COLORS.map((color) => (
                    <button
                      key={color}
                      type="button"
                      className={`h-8 w-8 rounded-full border-2 transition-transform ${
                        selectedColor === color ? "border-foreground scale-110" : "border-transparent"
                      }`}
                      style={{ backgroundColor: color }}
                      aria-label={COLOR_NAMES[color] ?? color}
                      aria-pressed={selectedColor === color}
                      onClick={() => setSelectedColor(color)}
                    />
                  ))}
                </div>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label htmlFor="weeklyHourGoal">Weekly hours</Label>
                <Input id="weeklyHourGoal" name="weeklyHourGoal" type="number" min={0} step={0.5} placeholder="14" />
              </div>
              <div className="space-y-2">
                <Label htmlFor="budget">Budget ($)</Label>
                <Input id="budget" name="budget" type="number" min={0} step={1} placeholder="1500" />
              </div>
            </div>

            <div className="space-y-2">
              <Label htmlFor="startDate">Start date</Label>
              <Input id="startDate" name="startDate" type="date" />
            </div>

            <Button type="submit" className="w-full" disabled={isPending}>
              {isPending ? "Creating..." : "Create Curriculum"}
            </Button>
          </form>
        </div>
      </DialogContent>
    </Dialog>
  );
}
