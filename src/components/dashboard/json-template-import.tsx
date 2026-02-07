"use client";

import { useState, useRef } from "react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Card } from "@/components/ui/card";
import { Upload, FileJson, X } from "lucide-react";
import { toast } from "sonner";
import { z } from "zod";

const templateTopicSchema = z.object({
  name: z.string().min(1),
  courseName: z.string().default(""),
  resourceUrl: z.string().optional(),
  estimatedHours: z.number().min(0).default(0),
  cost: z.number().min(0).default(0),
  sortOrder: z.number().int().default(0),
});

const templatePhaseSchema = z.object({
  name: z.string().min(1),
  phaseNumber: z.number().int().min(1),
  description: z.string().default(""),
  weekStart: z.number().int().min(1),
  weekEnd: z.number().int().min(1),
  estimatedHours: z.number().min(0).default(0),
  checkpoint: z.string().default(""),
  topics: z.array(templateTopicSchema).default([]),
});

const templateSchema = z.object({
  name: z.string().min(1, "Template must have a name"),
  description: z.string().default(""),
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/, "Color must be a hex color like #3b82f6"),
  icon: z.string().default(""),
  weeklyHourGoal: z.number().min(0).default(0),
  budget: z.number().min(0).default(0),
  phases: z.array(templatePhaseSchema).min(1, "Template must have at least one phase"),
});

type TemplateData = z.infer<typeof templateSchema>;

interface JsonTemplateImportProps {
  onImport: (template: TemplateData) => void;
  disabled: boolean;
}

export function JsonTemplateImport({ onImport, disabled }: JsonTemplateImportProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [jsonText, setJsonText] = useState("");
  const [error, setError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  function validate(text: string): TemplateData | null {
    setError(null);
    let parsed: unknown;
    try {
      parsed = JSON.parse(text);
    } catch {
      setError("Invalid JSON syntax");
      return null;
    }

    const result = templateSchema.safeParse(parsed);
    if (!result.success) {
      const firstError = result.error.issues[0];
      setError(`${firstError.path.join(".")}: ${firstError.message}`);
      return null;
    }

    return result.data;
  }

  function handleImport() {
    const template = validate(jsonText);
    if (template) {
      onImport(template);
      setJsonText("");
      setIsOpen(false);
    }
  }

  function handleFileUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.name.endsWith(".json")) {
      toast.error("Please select a .json file");
      return;
    }

    const reader = new FileReader();
    reader.onload = (event) => {
      const text = event.target?.result as string;
      setJsonText(text);
      setError(null);
    };
    reader.readAsText(file);

    // Reset so the same file can be re-selected
    e.target.value = "";
  }

  if (!isOpen) {
    return (
      <Button
        variant="outline"
        className="w-full border-dashed"
        onClick={() => setIsOpen(true)}
        disabled={disabled}
      >
        <FileJson className="mr-2 h-4 w-4" />
        Import JSON Template
      </Button>
    );
  }

  return (
    <Card className="p-4 space-y-3">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2 text-sm font-medium">
          <FileJson className="h-4 w-4 text-primary" />
          Import JSON Template
        </div>
        <Button variant="ghost" size="icon" className="h-6 w-6" onClick={() => { setIsOpen(false); setJsonText(""); setError(null); }}>
          <X className="h-4 w-4" />
        </Button>
      </div>

      <Textarea
        value={jsonText}
        onChange={(e) => { setJsonText(e.target.value); setError(null); }}
        placeholder={'Paste your JSON template here...\n\n{\n  "name": "My Curriculum",\n  "description": "...",\n  "color": "#3b82f6",\n  "icon": "📚",\n  "weeklyHourGoal": 10,\n  "budget": 500,\n  "phases": [...]\n}'}
        rows={6}
        className="font-mono text-xs"
      />

      {error && (
        <p className="text-xs text-destructive">{error}</p>
      )}

      <div className="flex items-center gap-2">
        <input
          ref={fileInputRef}
          type="file"
          accept=".json"
          onChange={handleFileUpload}
          className="hidden"
        />
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => fileInputRef.current?.click()}
          disabled={disabled}
        >
          <Upload className="mr-1.5 h-3 w-3" />
          Choose File
        </Button>
        <div className="flex-1" />
        <Button
          type="button"
          size="sm"
          onClick={handleImport}
          disabled={disabled || !jsonText.trim()}
        >
          {disabled ? "Importing..." : "Import"}
        </Button>
      </div>
    </Card>
  );
}
