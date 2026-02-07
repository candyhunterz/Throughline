"use client";

import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Plus, X } from "lucide-react";
import { createTopic } from "@/actions/topic";
import { TopicTagSelect } from "./topic-tag-select";
import { toast } from "sonner";

interface AddTopicFormProps {
  curriculumId: number;
  phaseId: number;
}

export function AddTopicForm({ curriculumId, phaseId }: AddTopicFormProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [isPending, startTransition] = useTransition();
  const [selectedTags, setSelectedTags] = useState<string[]>([]);

  function handleSubmit(formData: FormData) {
    formData.set("tags", JSON.stringify(selectedTags));
    startTransition(async () => {
      try {
        await createTopic(phaseId, curriculumId, formData);
        toast.success("Topic added");
        setIsOpen(false);
        setSelectedTags([]);
      } catch {
        toast.error("Failed to add topic");
      }
    });
  }

  if (!isOpen) {
    return (
      <Button variant="ghost" size="sm" className="text-muted-foreground" onClick={() => setIsOpen(true)}>
        <Plus className="mr-1 h-3 w-3" /> Add Topic
      </Button>
    );
  }

  return (
    <div className="rounded-md border border-border p-3 mt-2">
      <div className="flex items-center justify-between mb-3">
        <span className="text-sm font-medium">New Topic</span>
        <Button variant="ghost" size="icon" className="h-6 w-6" onClick={() => setIsOpen(false)}>
          <X className="h-3 w-3" />
        </Button>
      </div>

      <form action={handleSubmit} className="space-y-3">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="space-y-1">
            <Label htmlFor="topic-name" className="text-xs">Name</Label>
            <Input id="topic-name" name="name" placeholder="e.g. Docker fundamentals" required className="h-8 text-sm" />
          </div>
          <div className="space-y-1">
            <Label htmlFor="topic-course" className="text-xs">Course/Resource</Label>
            <Input id="topic-course" name="courseName" placeholder="e.g. Udemy course" className="h-8 text-sm" />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="space-y-1">
            <Label htmlFor="topic-url" className="text-xs">URL</Label>
            <Input id="topic-url" name="resourceUrl" placeholder="https://..." className="h-8 text-sm" />
          </div>
          <div className="space-y-1">
            <Label htmlFor="topic-hours" className="text-xs">Hours</Label>
            <Input id="topic-hours" name="estimatedHours" type="number" min={0} step={0.5} className="h-8 text-sm" />
          </div>
          <div className="space-y-1">
            <Label htmlFor="topic-cost" className="text-xs">Cost ($)</Label>
            <Input id="topic-cost" name="cost" type="number" min={0} step={1} className="h-8 text-sm" />
          </div>
        </div>

        <div className="space-y-1">
          <Label className="text-xs">Tags</Label>
          <TopicTagSelect selectedTags={selectedTags} onChange={setSelectedTags} />
        </div>

        <div className="flex gap-2 justify-end">
          <Button type="button" variant="ghost" size="sm" onClick={() => setIsOpen(false)}>Cancel</Button>
          <Button type="submit" size="sm" disabled={isPending}>
            {isPending ? "Adding..." : "Add"}
          </Button>
        </div>
      </form>
    </div>
  );
}
