"use client";

import { Sparkles } from "lucide-react";
import { seedDomainsAction } from "@/actions/life";
import { Button } from "@/components/ui/button";
import { useLifeAction } from "./use-life-action";

/** Adds the starter domain suggestions the person does not already have. */
export function SeedDomainsButton({
  names,
  label = "Add suggested domains",
  variant = "outline",
  size = "default",
}: {
  names?: string[];
  label?: string;
  variant?: "default" | "outline" | "secondary" | "ghost";
  size?: "default" | "sm";
}) {
  const { pending, run } = useLifeAction();
  return (
    <Button
      type="button"
      variant={variant}
      size={size}
      disabled={pending}
      onClick={() =>
        run(() => seedDomainsAction(names ? { names } : {}), {
          success: names?.length === 1 ? `Added ${names[0]}` : "Suggested domains added",
        })
      }
    >
      <Sparkles className="mr-2 h-4 w-4" aria-hidden />
      {pending ? "Adding…" : label}
    </Button>
  );
}
