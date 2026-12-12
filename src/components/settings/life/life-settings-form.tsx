"use client";

import { useId, useMemo, useState, useSyncExternalStore, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { friendlyError } from "@/components/life/friendly-error";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { updateLifeSettingsAction } from "@/actions/life";
import { selectClassName } from "@/components/life/outcomes/fields";
import { cn } from "@/lib/utils";

export type LifeSettingsValues = {
  timeZone: string;
  aiUsageEnabled: boolean;
  reviewsEnabled: boolean;
  allocationEnabled: boolean;
  /** Null until the person describes an allocation. */
  allocationProduction: number | null;
  allocationOptimization: number | null;
  allocationExploration: number | null;
  inactiveThreadDays: number;
  agentsMayDirectlyUpdate: boolean;
};

const noopSubscribe = () => () => {};
const browserTimeZone = () => Intl.DateTimeFormat().resolvedOptions().timeZone;
const serverTimeZone = () => null;

function ToggleRow({
  id,
  label,
  description,
  checked,
  onChange,
}: {
  id: string;
  label: string;
  description: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
}) {
  return (
    <div className="flex items-start justify-between gap-4">
      <div className="space-y-0.5">
        <Label htmlFor={id} className="text-sm font-medium">
          {label}
        </Label>
        <p id={`${id}-description`} className="text-xs text-muted-foreground">
          {description}
        </p>
      </div>
      <Switch id={id} checked={checked} onCheckedChange={onChange} aria-describedby={`${id}-description`} />
    </div>
  );
}

export function LifeSettingsForm({ initial, timeZones }: { initial: LifeSettingsValues; timeZones: string[] }) {
  const id = useId();
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [values, setValues] = useState(initial);
  const [search, setSearch] = useState("");
  const detected = useSyncExternalStore(noopSubscribe, browserTimeZone, serverTimeZone);
  const allocationParts = [values.allocationProduction, values.allocationOptimization, values.allocationExploration];
  const allocationComplete = allocationParts.every((part) => part !== null);
  const allocationSum = allocationParts.reduce<number>((sum, part) => sum + (part ?? 0), 0);
  // The numbers only need to add up while the allocation is switched on.
  const allocationValid = !values.allocationEnabled || (allocationComplete && allocationSum === 100);
  const daysValid = Number.isInteger(values.inactiveThreadDays) && values.inactiveThreadDays >= 7 && values.inactiveThreadDays <= 3650;

  const filteredZones = useMemo(() => {
    const query = search.trim().toLowerCase().replace(/\s+/g, "_");
    const list = query ? timeZones.filter((zone) => zone.toLowerCase().includes(query)) : timeZones;
    return list.includes(values.timeZone) ? list : [values.timeZone, ...list];
  }, [search, timeZones, values.timeZone]);

  function set<K extends keyof LifeSettingsValues>(key: K, value: LifeSettingsValues[K]) {
    setValues((current) => ({ ...current, [key]: value }));
  }

  function save(event: React.FormEvent) {
    event.preventDefault();
    if (!allocationValid) return toast.error("Fill in production, optimization and exploration so they add up to 100");
    if (!daysValid) return toast.error("Choose between 7 and 3650 days");
    const changed = Object.fromEntries(
      (Object.keys(values) as (keyof LifeSettingsValues)[])
        .filter((key) => values[key] !== initial[key])
        .map((key) => [key, values[key]]),
    );
    if (Object.keys(changed).length === 0) return toast("Nothing has changed");
    // Allocation numbers are validated together, so send all three when any changes.
    if ("allocationProduction" in changed || "allocationOptimization" in changed || "allocationExploration" in changed) {
      changed.allocationProduction = values.allocationProduction;
      changed.allocationOptimization = values.allocationOptimization;
      changed.allocationExploration = values.allocationExploration;
    }
    startTransition(async () => {
      const result = await updateLifeSettingsAction(changed);
      if (!result.ok) return void toast.error(friendlyError(result.error));
      toast.success("Settings saved");
      router.refresh();
    });
  }

  const allocationField = (key: "allocationProduction" | "allocationOptimization" | "allocationExploration", label: string) => (
    <div className="space-y-1.5">
      <Label htmlFor={`${id}-${key}`}>{label}</Label>
      <div className="flex items-center gap-2">
        <Input
          id={`${id}-${key}`}
          type="number"
          inputMode="numeric"
          min={0}
          max={100}
          step={1}
          value={values[key] === null || Number.isNaN(values[key]) ? "" : (values[key] as number)}
          onChange={(event) => set(key, event.target.value === "" ? null : Math.round(Number(event.target.value)))}
          disabled={!values.allocationEnabled}
          placeholder="—"
          aria-invalid={!allocationValid}
          className="w-24"
        />
        <span className="text-sm text-muted-foreground">%</span>
      </div>
    </div>
  );

  return (
    <section id="life-settings" aria-labelledby={`${id}-heading`} className="scroll-mt-20">
      <h2 id={`${id}-heading`} className="mb-1 font-mono text-lg font-semibold">
        Life
      </h2>
      <p className="mb-4 text-sm text-muted-foreground">How Throughline keeps your life record. Everything here can change later.</p>
      <Card className="p-6">
        <form onSubmit={save} className="space-y-8">
          <fieldset className="space-y-2">
            <legend className="text-sm font-medium">Time zone</legend>
            <p className="text-xs text-muted-foreground">Weeks, months and years in reviews follow this time zone.</p>
            <div className="grid gap-2 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor={`${id}-tz-search`} className="text-xs font-normal text-muted-foreground">
                  Search
                </Label>
                <Input
                  id={`${id}-tz-search`}
                  type="search"
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                  placeholder="e.g. Lisbon or Pacific"
                  aria-controls={`${id}-tz`}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor={`${id}-tz`} className="text-xs font-normal text-muted-foreground">
                  Time zone ({filteredZones.length} shown)
                </Label>
                <select
                  id={`${id}-tz`}
                  className={cn(selectClassName)}
                  value={values.timeZone}
                  onChange={(event) => set("timeZone", event.target.value)}
                >
                  {filteredZones.map((zone) => (
                    <option key={zone} value={zone}>
                      {zone.replace(/_/g, " ")}
                    </option>
                  ))}
                </select>
              </div>
            </div>
            {detected && detected !== values.timeZone ? (
              <p className="text-xs text-muted-foreground">
                This browser is set to {detected.replace(/_/g, " ")}.{" "}
                <button
                  type="button"
                  className="rounded-sm text-primary underline-offset-2 outline-none hover:underline focus-visible:ring-[3px] focus-visible:ring-ring/50"
                  onClick={() => set("timeZone", detected)}
                >
                  Use it
                </button>
              </p>
            ) : null}
          </fieldset>

          <fieldset className="space-y-4">
            <legend className="text-sm font-medium">Optional modules</legend>
            <ToggleRow
              id={`${id}-reviews`}
              label="Reviews"
              description="Weekly, monthly and annual look-backs you can write when you like."
              checked={values.reviewsEnabled}
              onChange={(checked) => set("reviewsEnabled", checked)}
            />
            <ToggleRow
              id={`${id}-ai-usage`}
              label="AI usage"
              description="Describes how AI-assisted effort was spent and what it led to. Off unless you want it."
              checked={values.aiUsageEnabled}
              onChange={(checked) => set("aiUsageEnabled", checked)}
            />
          </fieldset>

          <fieldset className="space-y-4">
            <legend className="text-sm font-medium">AI effort allocation</legend>
            <ToggleRow
              id={`${id}-allocation`}
              label="Describe how you like to divide AI-assisted effort"
              description="Something to reflect on, if you like. Personal enjoyment is never counted."
              checked={values.allocationEnabled}
              onChange={(checked) => set("allocationEnabled", checked)}
            />
            <div className="grid gap-4 sm:grid-cols-3">
              {allocationField("allocationProduction", "Production")}
              {allocationField("allocationOptimization", "Optimization")}
              {allocationField("allocationExploration", "Exploration")}
            </div>
            <p className={cn("text-xs", allocationValid ? "text-muted-foreground" : "text-destructive")} role="status">
              {!values.allocationEnabled
                ? "Off. Switch it on to describe a split; nothing is compared until you do."
                : !allocationComplete
                  ? "Fill in all three, in percent. Together they make 100."
                  : allocationSum === 100
                    ? "Adds up to 100."
                    : `Adds up to ${allocationSum}; it needs to be 100.`}
            </p>
          </fieldset>

          <div className="space-y-1.5">
            <Label htmlFor={`${id}-inactive`}>When to call a thread resting</Label>
            <div className="flex items-center gap-2">
              <Input
                id={`${id}-inactive`}
                type="number"
                inputMode="numeric"
                min={7}
                max={3650}
                value={values.inactiveThreadDays}
                onChange={(event) => set("inactiveThreadDays", Math.round(Number(event.target.value)))}
                aria-invalid={!daysValid}
                aria-describedby={`${id}-inactive-hint`}
                className="w-28"
              />
              <span className="text-sm text-muted-foreground">days with nothing recorded</span>
            </div>
            <p id={`${id}-inactive-hint`} className="text-xs text-muted-foreground">
              Resting is not a problem. It only lets reviews mention threads you might want to pause or let go.
            </p>
          </div>

          <ToggleRow
            id={`${id}-agents-direct`}
            label="Let agents update records directly"
            description="Off: when an agent wants to change something important, like a thread's title, status or motivation, the change waits for your approval in Waiting for you. On: those changes apply straight away and stay in the history. Agents can never confirm or verify outcomes for you either way."
            checked={values.agentsMayDirectlyUpdate}
            onChange={(checked) => set("agentsMayDirectlyUpdate", checked)}
          />

          <div className="flex justify-end">
            <Button type="submit" disabled={isPending || !allocationValid || !daysValid}>
              {isPending ? "Saving…" : "Save life settings"}
            </Button>
          </div>
        </form>
      </Card>
    </section>
  );
}
