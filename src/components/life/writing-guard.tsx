"use client";

/**
 * Small helpers that keep a person's writing safe: a quiet "discard what you wrote?" step
 * before a form with unsaved text closes, drafts kept in this browser while they write,
 * and focus handed back to whatever opened a dialog or sheet.
 */
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";

/* ------------------------------------------------------------------ drafts */

const PREFIX = "throughline:draft:";

/** Reads a draft saved in this browser, or null when there is none (or storage is unavailable). */
export function readDraft<T>(key: string): T | null {
  try {
    const raw = window.localStorage.getItem(PREFIX + key);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}

/** Saves a draft in this browser. Passing null removes it. */
export function writeDraft(key: string, value: unknown) {
  try {
    if (value === null) window.localStorage.removeItem(PREFIX + key);
    else window.localStorage.setItem(PREFIX + key, JSON.stringify(value));
  } catch {
    // Storage full or unavailable: the draft just isn't kept.
  }
}

export function clearDraft(key: string) {
  writeDraft(key, null);
}

/**
 * Keeps a copy of what the person is writing in this browser, a moment after they stop
 * typing. An empty draft removes the stored copy. Pass a null key to pause saving.
 */
export function useDraftAutosave(key: string | null, value: unknown, empty: boolean) {
  const serialized = JSON.stringify(value);
  useEffect(() => {
    if (!key) return;
    const timer = window.setTimeout(() => writeDraft(key, empty ? null : JSON.parse(serialized)), 400);
    return () => window.clearTimeout(timer);
  }, [key, serialized, empty]);
}

/* ---------------------------------------------------------- discard guard */

/**
 * Wraps a close request: when `dirty` is true it first asks whether to discard the
 * writing. Render `dialog` somewhere inside the component.
 */
export function useDiscardGuard(dirty: boolean, onDiscard?: () => void) {
  const [asking, setAsking] = useState(false);
  const closeRef = useRef<(() => void) | null>(null);

  function requestClose(close: () => void) {
    if (!dirty) return close();
    closeRef.current = close;
    setAsking(true);
  }

  const dialog = (
    <DiscardDialog
      open={asking}
      onKeep={() => setAsking(false)}
      onDiscard={() => {
        setAsking(false);
        onDiscard?.();
        closeRef.current?.();
        closeRef.current = null;
      }}
    />
  );

  return { requestClose, dialog };
}

export function DiscardDialog({ open, onKeep, onDiscard }: { open: boolean; onKeep: () => void; onDiscard: () => void }) {
  return (
    <Dialog open={open} onOpenChange={(next) => !next && onKeep()}>
      <DialogContent className="sm:max-w-sm" showCloseButton={false}>
        <DialogHeader>
          <DialogTitle className="font-mono">Discard what you wrote?</DialogTitle>
          <DialogDescription>It hasn&apos;t been saved yet.</DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button type="button" variant="outline" onClick={onKeep} autoFocus>
            Keep writing
          </Button>
          <Button type="button" variant="ghost" onClick={onDiscard}>
            Discard
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/* ------------------------------------------------------------ focus return */

/**
 * For dialogs and sheets opened without a DialogTrigger: remembers what had focus when
 * the content opened and hands focus back to it on close. Spread onto the Content.
 */
export function useReturnFocus() {
  const ref = useRef<HTMLElement | null>(null);
  return {
    onOpenAutoFocus: () => {
      const active = document.activeElement;
      ref.current = active instanceof HTMLElement && active !== document.body ? active : null;
    },
    onCloseAutoFocus: (event: Event) => {
      const element = ref.current;
      ref.current = null;
      if (element && element.isConnected) {
        event.preventDefault();
        element.focus();
      }
    },
  };
}
