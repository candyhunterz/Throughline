"use client";

import { useId } from "react";
import { Plus, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";
import { DATE_PRECISIONS, VISIBILITIES, VISIBILITY_LABELS } from "@/lib/life/constants";

export const DATE_PRECISION_LABELS: Record<(typeof DATE_PRECISIONS)[number], string> = {
  day: "Exact day",
  month: "Month",
  year: "Year",
  approximate: "Approximate",
};

export const selectClassName =
  "border-input dark:bg-input/30 h-9 w-full min-w-0 rounded-md border bg-transparent px-3 py-1 text-base shadow-xs outline-none transition-[color,box-shadow] focus-visible:border-ring focus-visible:ring-ring/50 focus-visible:ring-[3px] disabled:cursor-not-allowed disabled:opacity-50 md:text-sm [&>option]:bg-background";

/** A plain native select: keyboard and mobile friendly, styled like an input. */
export function NativeSelect({ className, ...props }: React.ComponentProps<"select">) {
  return <select className={cn(selectClassName, className)} {...props} />;
}

export function Field({
  label,
  htmlFor,
  hint,
  children,
  className,
}: {
  label: string;
  htmlFor?: string;
  hint?: string;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("space-y-1.5", className)}>
      <Label htmlFor={htmlFor}>{label}</Label>
      {children}
      {hint ? <p className="text-xs text-muted-foreground">{hint}</p> : null}
    </div>
  );
}

export function VisibilitySelect({ id, value, onChange }: { id: string; value: string; onChange: (value: string) => void }) {
  return (
    <NativeSelect id={id} value={value} onChange={(event) => onChange(event.target.value)}>
      {VISIBILITIES.map((visibility) => (
        <option key={visibility} value={visibility}>
          {VISIBILITY_LABELS[visibility]}
        </option>
      ))}
    </NativeSelect>
  );
}

export function PrecisionSelect({ id, value, onChange }: { id: string; value: string; onChange: (value: string) => void }) {
  return (
    <NativeSelect id={id} value={value} onChange={(event) => onChange(event.target.value)}>
      {DATE_PRECISIONS.map((precision) => (
        <option key={precision} value={precision}>
          {DATE_PRECISION_LABELS[precision]}
        </option>
      ))}
    </NativeSelect>
  );
}

/** A group of checkboxes for picking threads or domains. */
export function MultiCheckList({
  legend,
  options,
  selected,
  onChange,
  emptyText,
}: {
  legend: string;
  options: { id: string; label: string }[];
  selected: string[];
  onChange: (ids: string[]) => void;
  emptyText: string;
}) {
  const baseId = useId();
  return (
    <fieldset className="space-y-1.5">
      <legend className="text-sm font-medium leading-none">{legend}</legend>
      {options.length === 0 ? (
        <p className="text-xs text-muted-foreground">{emptyText}</p>
      ) : (
        <div className="max-h-40 space-y-1 overflow-y-auto rounded-md border p-2">
          {options.map((option) => {
            const checkboxId = `${baseId}-${option.id}`;
            const checked = selected.includes(option.id);
            return (
              <div key={option.id} className="flex items-center gap-2 rounded px-1 py-0.5">
                <Checkbox
                  id={checkboxId}
                  checked={checked}
                  onCheckedChange={(value) =>
                    onChange(value === true ? [...selected, option.id] : selected.filter((id) => id !== option.id))
                  }
                />
                <Label htmlFor={checkboxId} className="cursor-pointer text-sm font-normal">
                  {option.label}
                </Label>
              </div>
            );
          })}
        </div>
      )}
    </fieldset>
  );
}

export type LinkRow = { label: string; url: string };

export function LinkRowsEditor({
  legend,
  rows,
  onChange,
  labelPlaceholder = "Label",
}: {
  legend: string;
  rows: LinkRow[];
  onChange: (rows: LinkRow[]) => void;
  labelPlaceholder?: string;
}) {
  const baseId = useId();
  return (
    <fieldset className="space-y-2">
      <legend className="text-sm font-medium leading-none">{legend}</legend>
      {rows.map((row, index) => (
        <div key={index} className="flex flex-col gap-2 sm:flex-row">
          <Input
            aria-label={`${legend} ${index + 1} label`}
            id={`${baseId}-label-${index}`}
            placeholder={labelPlaceholder}
            value={row.label}
            maxLength={120}
            onChange={(event) => onChange(rows.map((item, i) => (i === index ? { ...item, label: event.target.value } : item)))}
          />
          <div className="flex gap-2 sm:flex-[1.4]">
            <Input
              aria-label={`${legend} ${index + 1} link`}
              type="url"
              inputMode="url"
              placeholder="https://example.com/…"
              value={row.url}
              maxLength={2000}
              onChange={(event) => onChange(rows.map((item, i) => (i === index ? { ...item, url: event.target.value } : item)))}
            />
            <Button
              type="button"
              variant="ghost"
              size="icon"
              aria-label={`Remove ${legend.toLowerCase()} ${index + 1}`}
              onClick={() => onChange(rows.filter((_, i) => i !== index))}
            >
              <X />
            </Button>
          </div>
        </div>
      ))}
      <Button type="button" variant="outline" size="sm" onClick={() => onChange([...rows, { label: "", url: "" }])}>
        <Plus /> Add a link
      </Button>
    </fieldset>
  );
}

/** Rows with a URL that is not http(s) are rejected by the server; check before sending. */
export function isHttpUrl(value: string) {
  try {
    const url = new URL(value);
    return url.protocol === "http:" || url.protocol === "https:";
  } catch {
    return false;
  }
}
