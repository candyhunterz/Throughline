"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef } from "react";
import { useRouter } from "next/navigation";
import { updateThreadAction } from "@/actions/life";
import { useLifeAction } from "../use-life-action";

type SaveOptions = { success?: string; onSuccess?: () => void; onError?: () => void };

type ThreadEditor = {
  threadId: string;
  pending: boolean;
  save: (patch: Record<string, unknown>, options?: SaveOptions) => void;
};

const ThreadEditorContext = createContext<ThreadEditor | null>(null);

/**
 * Every inline edit on a thread page goes through here, so each save carries the latest
 * version the page knows about and a concurrent change shows up as a clear message.
 */
export function ThreadEditorProvider({
  threadId,
  version,
  children,
}: {
  threadId: string;
  version: number;
  children: React.ReactNode;
}) {
  const router = useRouter();
  const { pending, run } = useLifeAction();
  const versionRef = useRef(version);

  useEffect(() => {
    versionRef.current = Math.max(versionRef.current, version);
  }, [version]);

  const save = useCallback(
    (patch: Record<string, unknown>, options: SaveOptions = {}) => {
      run(() => updateThreadAction(threadId, { ...patch, expectedVersion: versionRef.current }), {
        success: options.success ?? "Saved",
        onSuccess: (thread) => {
          if (thread) versionRef.current = thread.version;
          options.onSuccess?.();
        },
        onError: (error) => {
          // Someone (often an agent) changed the thread meanwhile: show the latest.
          if (/changed since/i.test(error)) router.refresh();
          options.onError?.();
        },
      });
    },
    [run, threadId, router],
  );

  const value = useMemo(() => ({ threadId, pending, save }), [threadId, pending, save]);
  return <ThreadEditorContext.Provider value={value}>{children}</ThreadEditorContext.Provider>;
}

export function useThreadEditor() {
  const editor = useContext(ThreadEditorContext);
  if (!editor) throw new Error("useThreadEditor must be used inside ThreadEditorProvider");
  return editor;
}
