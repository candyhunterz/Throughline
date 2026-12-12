"use client";

import { cn } from "@/lib/utils";
import type { Visibility } from "@/lib/life/constants";
import { VISIBILITY_HELP } from "./labels";

/** Who can see this: a radio group with a plain explanation beside each choice. */
export function VisibilityChoice({
  name,
  value,
  onChange,
  options,
  disabled = false,
  legend = "Who can see it",
}: {
  name: string;
  value: Visibility;
  onChange: (value: Visibility) => void;
  options: readonly Visibility[];
  disabled?: boolean;
  legend?: string;
}) {
  return (
    <fieldset className="space-y-2" disabled={disabled}>
      <legend className="text-sm font-medium">{legend}</legend>
      <div className="grid gap-2">
        {options.map((option) => {
          const id = `${name}-${option}`;
          return (
            <label
              key={option}
              htmlFor={id}
              className={cn(
                "flex cursor-pointer items-start gap-3 rounded-md border p-3 text-sm transition-colors focus-within:ring-[3px] focus-within:ring-ring/50",
                value === option ? "border-primary bg-primary/5" : "border-border hover:bg-accent/40",
              )}
            >
              <input
                id={id}
                type="radio"
                name={name}
                value={option}
                checked={value === option}
                onChange={() => onChange(option)}
                className="mt-0.5 accent-[var(--primary)] outline-none"
              />
              <span>
                <span className="font-medium">{VISIBILITY_HELP[option].label}</span>
                <span className="block text-xs text-muted-foreground">{VISIBILITY_HELP[option].help}</span>
              </span>
            </label>
          );
        })}
      </div>
    </fieldset>
  );
}
