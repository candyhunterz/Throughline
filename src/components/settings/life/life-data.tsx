"use client";

import { useId, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Download, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { friendlyError } from "@/components/life/friendly-error";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { deleteAllLifeDataAction, exportLifeDataAction } from "@/actions/life";

/** `confirmationPhrase` is DELETE_CONFIRMATION from src/lib/life/data.ts, passed in by the server page. */
export function LifeData({ confirmationPhrase }: { confirmationPhrase: string }) {
  const id = useId();
  const router = useRouter();
  const [isExporting, startExport] = useTransition();
  const [isDeleting, startDelete] = useTransition();
  const [open, setOpen] = useState(false);
  const [typed, setTyped] = useState("");
  const matches = typed.trim() === confirmationPhrase;

  function exportData() {
    startExport(async () => {
      const result = await exportLifeDataAction();
      if (!result.ok) return void toast.error(friendlyError(result.error));
      const blob = new Blob([result.data], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `throughline-life-export-${new Date().toISOString().slice(0, 10)}.json`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
      toast.success("Your life data is downloading");
    });
  }

  function deleteAll() {
    if (!matches) return;
    startDelete(async () => {
      const result = await deleteAllLifeDataAction(typed.trim());
      if (!result.ok) return void toast.error(friendlyError(result.error));
      toast.success("Your life data has been deleted");
      setOpen(false);
      setTyped("");
      router.refresh();
    });
  }

  return (
    <section id="life-data" aria-labelledby={`${id}-heading`} className="scroll-mt-20">
      <h2 id={`${id}-heading`} className="mb-1 font-mono text-lg font-semibold">
        Your life data
      </h2>
      <p className="mb-4 text-sm text-muted-foreground">Take a copy with you, or remove it entirely. Both are yours alone to do.</p>
      <Card className="space-y-6 p-6">
        <div className="space-y-2">
          <p className="text-sm">
            Download every thread, outcome, event, reflection, review and setting as a JSON file, including the history of
            changes.
          </p>
          <Button variant="outline" onClick={exportData} disabled={isExporting}>
            <Download /> {isExporting ? "Preparing…" : "Export life data"}
          </Button>
        </div>

        <div className="space-y-2 border-t pt-6">
          <p className="text-sm">
            Permanently delete all life records and their history. Your learning curriculums and your account stay as they are.
          </p>
          <Button variant="outline" className="text-destructive hover:text-destructive" onClick={() => setOpen(true)}>
            <Trash2 /> Delete all life data
          </Button>
        </div>
      </Card>

      <Dialog
        open={open}
        onOpenChange={(next) => {
          setOpen(next);
          if (!next) setTyped("");
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Delete all life data?</DialogTitle>
            <DialogDescription>
              This permanently removes every life domain, thread, goal, outcome, evidence link, activity, event, reflection,
              review, pending suggestion and the history of changes. It cannot be undone. Learning data and your account are
              kept. You might want to export first.
            </DialogDescription>
          </DialogHeader>
          <form
            onSubmit={(event) => {
              event.preventDefault();
              deleteAll();
            }}
            className="space-y-2"
          >
            <Label htmlFor={`${id}-confirm`}>
              Type <span className="font-mono font-semibold">{confirmationPhrase}</span> to confirm
            </Label>
            <Input
              id={`${id}-confirm`}
              value={typed}
              onChange={(event) => setTyped(event.target.value)}
              autoComplete="off"
              spellCheck={false}
            />
            <DialogFooter className="pt-2">
              <Button type="button" variant="outline" onClick={() => setOpen(false)} disabled={isDeleting}>
                Cancel
              </Button>
              <Button type="submit" variant="destructive" disabled={!matches || isDeleting}>
                {isDeleting ? "Deleting…" : "Delete everything"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </section>
  );
}
