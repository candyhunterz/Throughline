"use client";

import { Card } from "@/components/ui/card";
import { Sparkles } from "lucide-react";

import devopsMlopsTemplate from "@/lib/templates/devops-mlops.json";
import webDevelopmentTemplate from "@/lib/templates/web-development.json";
import dataScienceTemplate from "@/lib/templates/data-science.json";
import languageLearningTemplate from "@/lib/templates/language-learning.json";

type TemplateData = typeof devopsMlopsTemplate;

const TEMPLATES: TemplateData[] = [
  devopsMlopsTemplate,
  webDevelopmentTemplate,
  dataScienceTemplate,
  languageLearningTemplate,
];

interface TemplateBrowserProps {
  onSelectTemplate: (template: TemplateData) => void;
  disabled: boolean;
}

function getEstimatedHours(template: TemplateData): number {
  return template.phases.reduce((sum, phase) => sum + phase.estimatedHours, 0);
}

export function TemplateBrowser({ onSelectTemplate, disabled }: TemplateBrowserProps) {
  return (
    <div className="space-y-3">
      <div className="flex items-center gap-2 text-sm font-medium text-muted-foreground">
        <Sparkles className="h-4 w-4 text-primary" />
        <span>Start from a template</span>
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        {TEMPLATES.map((template) => {
          const totalHours = getEstimatedHours(template);
          return (
            <button
              key={template.name}
              type="button"
              disabled={disabled}
              onClick={() => onSelectTemplate(template)}
              className="text-left w-full"
            >
              <Card className="p-4 hover:bg-accent/50 active:bg-accent/70 transition-colors cursor-pointer h-full border-dashed">
                <div className="flex items-start gap-3">
                  <span className="text-2xl">{template.icon}</span>
                  <div className="flex-1 min-w-0">
                    <h4 className="font-mono font-semibold text-sm truncate">
                      {template.name}
                    </h4>
                    <p className="text-xs text-muted-foreground mt-0.5 line-clamp-2">
                      {template.description}
                    </p>
                    <div className="flex items-center gap-3 mt-2 text-xs text-muted-foreground">
                      <span>{template.phases.length} phases</span>
                      <span className="text-muted-foreground/50">|</span>
                      <span>~{totalHours}h total</span>
                    </div>
                  </div>
                </div>
              </Card>
            </button>
          );
        })}
      </div>
    </div>
  );
}
