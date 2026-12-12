"use client";

import { useEffect, useId, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { resolvePendingAction } from "@/actions/life";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useLifeAction } from "@/components/life/threads/use-life-action";
import { useDiscardGuard } from "@/components/life/writing-guard";

type EntityType = "thread" | "goal" | "domain" | "outcome" | "event" | "reflection" | "proposal";
type Action = "confirm" | "verify" | "dismiss" | "accept" | "reject";

export type PendingButton = {
  action: Action;
  label: string;
  success: string;
  variant?: "default" | "outline" | "ghost";
  hint?: string;
};

/** The person's decision on one item an agent reported or proposed. */
export function PendingActions({
  entityType,
  id,
  title,
  buttons,
  extra,
}: {
  entityType: EntityType;
  id: string;
  title: string;
  buttons: PendingButton[];
  /** Another control to show in the same row, such as "Edit before confirming". */
  extra?: React.ReactNode;
}) {
  const router = useRouter();
  const { pending, run } = useLifeAction();
  const hints = buttons.filter((button) => button.hint);
  return (
    <div className="space-y-1.5">
      <div className="flex flex-wrap gap-2" role="group" aria-label={`Decide on ${title}`}>
        {buttons.map((button) => (
          <Button
            key={button.action}
            size="sm"
            variant={button.variant ?? "outline"}
            disabled={pending}
            onClick={() =>
              run(() => resolvePendingAction({ entityType, id, action: button.action }), {
                success: button.success,
                quietError: entityType === "proposal",
                onError: (error) => {
                  if (entityType !== "proposal") return;
                  if (/changed after this was proposed/i.test(error)) {
                    // A stale proposal (409) has been set aside; show the queue as it is now.
                    toast.error("This proposal no longer applies", { description: `${error}. It has been set aside.` });
                  } else {
                    toast.error(error);
                  }
                  router.refresh();
                },
              })
            }
          >
            {button.label}
          </Button>
        ))}
        {extra}
      </div>
      {hints.map((button) => (
        <p key={button.action} className="text-xs text-muted-foreground">
          {button.hint}
        </p>
      ))}
    </div>
  );
}

/** Keep an agent's interpretation, replace it with your own words, or dismiss it. */
export function InterpretationActions({ id }: { id: string }) {
  const formId = useId();
  const { pending, run } = useLifeAction();
  const [correcting, setCorrecting] = useState(false);
  const [words, setWords] = useState("");
  const correctButton = useRef<HTMLButtonElement>(null);
  const focusCorrectButton = useRef(false);
  const guard = useDiscardGuard(words.trim().length > 0);

  useEffect(() => {
    if (!correcting && focusCorrectButton.current) {
      focusCorrectButton.current = false;
      correctButton.current?.focus();
    }
  }, [correcting]);

  function stopCorrecting() {
    guard.requestClose(() => {
      setWords("");
      focusCorrectButton.current = true;
      setCorrecting(false);
    });
  }

  function resolve(action: "confirm" | "dismiss" | "correct") {
    run(
      () =>
        resolvePendingAction({
          entityType: "reflection",
          id,
          action,
          ...(action === "correct" ? { correction: words } : {}),
        }),
      {
        success: action === "confirm" ? "Kept" : action === "dismiss" ? "Dismissed" : "Saved in your words",
        onSuccess: () => setCorrecting(false),
      },
    );
  }

  if (correcting) {
    return (
      <form
        className="space-y-2"
        onSubmit={(event) => {
          event.preventDefault();
          if (words.trim()) resolve("correct");
        }}
      >
        {guard.dialog}
        <Label htmlFor={`${formId}-words`}>In your own words</Label>
        <Textarea
          id={`${formId}-words`}
          value={words}
          onChange={(event) => setWords(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Escape") {
              event.preventDefault();
              stopCorrecting();
            }
          }}
          rows={3}
          maxLength={20_000}
          autoFocus
          placeholder="What is actually true for you"
          aria-describedby={`${formId}-help`}
        />
        <p id={`${formId}-help`} className="text-xs text-muted-foreground">
          Your words are saved as your own reflection and replace the interpretation.
        </p>
        <div className="flex gap-2">
          <Button size="sm" type="submit" disabled={pending || !words.trim()}>
            {pending ? "Saving…" : "Save my words"}
          </Button>
          <Button size="sm" type="button" variant="ghost" onClick={stopCorrecting} disabled={pending}>
            Cancel
          </Button>
        </div>
      </form>
    );
  }

  return (
    <div className="flex flex-wrap gap-2" role="group" aria-label="Decide on this interpretation">
      <Button size="sm" disabled={pending} onClick={() => resolve("confirm")}>
        Keep
      </Button>
      <Button ref={correctButton} size="sm" variant="outline" disabled={pending} onClick={() => setCorrecting(true)}>
        Correct it
      </Button>
      <Button size="sm" variant="ghost" disabled={pending} onClick={() => resolve("dismiss")}>
        Dismiss
      </Button>
    </div>
  );
}
