"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Bot, Pencil, Trash2, User } from "lucide-react";
import { toast } from "sonner";
import { friendlyError } from "@/components/life/friendly-error";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { deleteReviewAction } from "@/actions/life";
import { VisibilityBadge } from "@/components/life/badges";
import { SafeMarkdown } from "@/components/life/safe-markdown";
import { formatLifeDate } from "@/components/life/format";
import { ReviewComposer, type ReviewPrompt } from "./review-composer";

export type SavedReview = {
  id: string;
  title: string | null;
  body: string;
  answers: Record<string, string>;
  authorType: string;
  visibility: string;
  version: number;
  source: { type: string; label: string | null };
  createdAt: string;
  updatedAt: string;
};

export function SavedReviews({
  reviews,
  period,
  periodStart,
  periodEnd,
  periodLabel,
  prompts,
  timeZone,
}: {
  reviews: SavedReview[];
  period: string;
  periodStart: string;
  periodEnd: string;
  periodLabel: string;
  prompts: ReviewPrompt[];
  timeZone: string;
}) {
  const router = useRouter();
  const [editingId, setEditingId] = useState<string | null>(null);
  const [deleting, setDeleting] = useState<SavedReview | null>(null);
  const [isPending, startTransition] = useTransition();
  const promptLabel = new Map(prompts.map((prompt) => [prompt.key, prompt.label]));

  function remove(review: SavedReview) {
    startTransition(async () => {
      const result = await deleteReviewAction(review.id);
      if (!result.ok) return void toast.error(friendlyError(result.error));
      toast.success("Review deleted");
      setDeleting(null);
      router.refresh();
    });
  }

  if (reviews.length === 0) {
    return <p className="text-sm text-muted-foreground">No review saved for {periodLabel} yet. Write one whenever you like, or not at all.</p>;
  }

  return (
    <>
    <ul className="space-y-4">
      {reviews.map((review) => {
        const agent = review.authorType === "agent";
        const answered = Object.entries(review.answers).filter(([, value]) => value?.trim());
        return (
          <li key={review.id}>
            <article className={agent ? "rounded-lg border border-dashed p-4" : "rounded-lg border bg-card p-4"}>
              {editingId === review.id ? (
                <ReviewComposer
                  period={period}
                  periodStart={periodStart}
                  periodEnd={periodEnd}
                  periodLabel={periodLabel}
                  prompts={prompts}
                  initial={{ id: review.id, title: review.title, body: review.body, answers: review.answers, version: review.version }}
                  onCancel={() => setEditingId(null)}
                  onDone={() => setEditingId(null)}
                />
              ) : (
                <div className="space-y-3">
                  <header className="flex flex-wrap items-start justify-between gap-2">
                    <div className="space-y-1">
                      <h3 className="font-medium">{review.title || "Untitled review"}</h3>
                      <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                        {agent ? (
                          <Badge variant="secondary" className="gap-1 text-xs font-normal">
                            <Bot className="h-3 w-3" aria-hidden />
                            Written by {review.source.label ?? "an agent"}, an interpretation
                          </Badge>
                        ) : (
                          <Badge variant="outline" className="gap-1 text-xs font-normal">
                            <User className="h-3 w-3" aria-hidden />
                            Written by you
                          </Badge>
                        )}
                        <VisibilityBadge visibility={review.visibility} />
                        <span>
                          Saved {formatLifeDate(review.createdAt, timeZone)}
                          {review.updatedAt !== review.createdAt ? `, edited ${formatLifeDate(review.updatedAt, timeZone)}` : ""}
                        </span>
                      </div>
                    </div>
                    <div className="flex gap-1">
                      <Button variant="ghost" size="sm" onClick={() => setEditingId(review.id)} aria-label={`Edit ${review.title || "review"}`}>
                        <Pencil /> Edit
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        className="text-destructive hover:text-destructive"
                        onClick={() => setDeleting(review)}
                        aria-label={`Delete ${review.title || "review"}`}
                      >
                        <Trash2 /> Delete
                      </Button>
                    </div>
                  </header>
                  {answered.length && prompts.length ? (
                    <dl className="space-y-3">
                      {answered.map(([key, value]) => (
                        <div key={key}>
                          <dt className="text-xs font-medium uppercase tracking-wide text-muted-foreground">{promptLabel.get(key) ?? key}</dt>
                          <dd>
                            <SafeMarkdown>{value}</SafeMarkdown>
                          </dd>
                        </div>
                      ))}
                    </dl>
                  ) : null}
                  {!(answered.length && prompts.length) || !review.body.startsWith("### ") ? <SafeMarkdown>{review.body}</SafeMarkdown> : null}
                </div>
              )}
            </article>
          </li>
        );
      })}
    </ul>

      <Dialog open={deleting !== null} onOpenChange={(open) => !open && setDeleting(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Delete this review?</DialogTitle>
            <DialogDescription>
              “{deleting?.title || "Untitled review"}” will be removed for good. The records it describes stay as they are.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDeleting(null)} disabled={isPending}>
              Keep it
            </Button>
            <Button variant="destructive" onClick={() => deleting && remove(deleting)} disabled={isPending}>
              {isPending ? "Deleting…" : "Delete"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
