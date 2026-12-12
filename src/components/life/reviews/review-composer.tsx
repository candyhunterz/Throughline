"use client";

import { useEffect, useId, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { friendlyError } from "@/components/life/friendly-error";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { saveReviewAction, updateReviewAction } from "@/actions/life";
import { Field } from "@/components/life/outcomes/fields";
import { clearDraft, readDraft, useDiscardGuard, useDraftAutosave } from "@/components/life/writing-guard";

export type ReviewPrompt = { key: string; label: string; joggers: string[] };
export type ReviewDraft = { id: string; title: string | null; body: string; answers: Record<string, string>; version: number };

/** Builds a readable body from annual answers when the person left the main text empty. */
function bodyFromAnswers(prompts: ReviewPrompt[], answers: Record<string, string>) {
  return prompts
    .filter((prompt) => answers[prompt.key]?.trim())
    .map((prompt) => `### ${prompt.label}\n\n${answers[prompt.key].trim()}`)
    .join("\n\n");
}

export function ReviewComposer({
  period,
  periodStart,
  periodEnd,
  periodLabel,
  prompts = [],
  initial,
  onDone,
  onCancel,
}: {
  period: string;
  periodStart: string;
  periodEnd: string;
  periodLabel: string;
  prompts?: ReviewPrompt[];
  initial?: ReviewDraft;
  onDone?: () => void;
  onCancel?: () => void;
}) {
  const id = useId();
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [title, setTitle] = useState(initial?.title ?? "");
  const [body, setBody] = useState(initial?.body ?? "");
  const [answers, setAnswers] = useState<Record<string, string>>(initial?.answers ?? {});
  const [restored, setRestored] = useState(false);
  const annual = prompts.length > 0;
  // New reviews keep a draft in this browser, one per period type and period.
  const draftKey = initial ? null : `review:${period}:${periodStart}`;
  const hasWords = Boolean(title.trim() || body.trim() || Object.values(answers).some((value) => value.trim()));
  const changed = initial
    ? title !== (initial.title ?? "") ||
      body !== initial.body ||
      JSON.stringify(answers) !== JSON.stringify(initial.answers ?? {})
    : hasWords;
  const guard = useDiscardGuard(changed, () => {
    if (draftKey) clearDraft(draftKey);
  });
  useDraftAutosave(draftKey, { title, body, answers }, !hasWords);

  useEffect(() => {
    if (!draftKey) return;
    const draft = readDraft<{ title?: unknown; body?: unknown; answers?: unknown }>(draftKey);
    if (!draft) return;
    const savedAnswers =
      draft.answers && typeof draft.answers === "object" && !Array.isArray(draft.answers)
        ? Object.fromEntries(Object.entries(draft.answers).filter((entry): entry is [string, string] => typeof entry[1] === "string"))
        : {};
    // Bring back what was being written here before (the draft lives in this browser only).
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setTitle(typeof draft.title === "string" ? draft.title : "");
    setBody(typeof draft.body === "string" ? draft.body : "");
    setAnswers(savedAnswers);
    setRestored(true);
  }, [draftKey]);

  function submit(event: React.FormEvent) {
    event.preventDefault();
    const cleanAnswers = Object.fromEntries(
      Object.entries(answers)
        .map(([key, value]) => [key, value.trim()])
        .filter(([, value]) => value),
    );
    const text = body.trim() || (annual ? bodyFromAnswers(prompts, cleanAnswers) : "");
    if (!text) return toast.error(annual ? "Write a few words, or answer at least one question" : "Write a few words first");

    startTransition(async () => {
      const result = initial
        ? await updateReviewAction(initial.id, {
            title,
            body: text,
            ...(annual ? { answers: cleanAnswers } : {}),
            expectedVersion: initial.version,
          })
        : await saveReviewAction({
            period,
            periodStart,
            periodEnd,
            title,
            body: text,
            ...(annual ? { answers: cleanAnswers } : {}),
          });
      if (!result.ok) return void toast.error(friendlyError(result.error));
      toast.success(initial ? "Review updated" : "Review saved");
      if (draftKey) clearDraft(draftKey);
      if (!initial) {
        setTitle("");
        setBody("");
        setAnswers({});
        setRestored(false);
      }
      router.refresh();
      onDone?.();
    });
  }

  return (
    <form onSubmit={submit} className="space-y-4">
      {guard.dialog}
      {restored && hasWords ? (
        <p className="flex flex-wrap items-center gap-x-2 text-xs text-muted-foreground" role="status">
          Your unsaved draft from earlier is back.
          <button
            type="button"
            className="rounded-sm text-primary underline-offset-2 outline-none hover:underline focus-visible:ring-[3px] focus-visible:ring-ring/50"
            onClick={() => guard.requestClose(() => {
              setTitle("");
              setBody("");
              setAnswers({});
              setRestored(false);
            })}
          >
            Start over
          </button>
        </p>
      ) : null}
      <Field label="Title (optional)" htmlFor={`${id}-title`}>
        <Input
          id={`${id}-title`}
          value={title}
          onChange={(event) => setTitle(event.target.value)}
          placeholder={`e.g. ${periodLabel}: slow and good`}
          maxLength={200}
        />
      </Field>

      {annual ? (
        <div className="space-y-5">
          {prompts.map((prompt) => (
            <div key={prompt.key} className="space-y-1.5">
              <Label htmlFor={`${id}-${prompt.key}`}>{prompt.label}</Label>
              {prompt.joggers.length ? (
                <p className="text-xs text-muted-foreground" id={`${id}-${prompt.key}-hint`}>
                  From your records: {prompt.joggers.join(" · ")}
                </p>
              ) : null}
              <Textarea
                id={`${id}-${prompt.key}`}
                aria-describedby={prompt.joggers.length ? `${id}-${prompt.key}-hint` : undefined}
                value={answers[prompt.key] ?? ""}
                onChange={(event) => setAnswers({ ...answers, [prompt.key]: event.target.value })}
                rows={3}
                maxLength={10_000}
              />
            </div>
          ))}
        </div>
      ) : null}

      <Field
        label={annual ? "Anything else (optional)" : "Your review"}
        htmlFor={`${id}-body`}
        hint={
          annual
            ? "Markdown is fine. If you leave this empty, your answers above become the review text."
            : "Markdown is fine. A sentence is enough."
        }
      >
        <Textarea
          id={`${id}-body`}
          value={body}
          onChange={(event) => setBody(event.target.value)}
          rows={annual ? 4 : 6}
          maxLength={50_000}
          placeholder={annual ? undefined : "What stood out? What would you like to remember?"}
        />
      </Field>

      <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        {onCancel ? (
          <Button type="button" variant="outline" onClick={() => guard.requestClose(onCancel)} disabled={isPending}>
            Cancel
          </Button>
        ) : null}
        <Button type="submit" disabled={isPending}>
          {isPending ? "Saving…" : initial ? "Save changes" : "Save review"}
        </Button>
      </div>
    </form>
  );
}
