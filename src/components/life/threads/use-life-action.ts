"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import type { ActionResult } from "@/actions/life";
import { friendlyError } from "@/components/life/friendly-error";

type RunOptions<T> = {
  /** Toast shown after success. Leave out for quiet saves. */
  success?: string;
  onSuccess?: (data: T) => void;
  onError?: (error: string) => void;
  /** Refresh server components after success (default true). */
  refresh?: boolean;
  /** Skip the default error toast, when onError tells the person itself. */
  quietError?: boolean;
};

/**
 * Runs a life server action in a transition: toasts the error, in plain words, when it fails,
 * refreshes the page's server data when it succeeds.
 */
export function useLifeAction() {
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  function run<T>(action: () => Promise<ActionResult<T>>, options: RunOptions<T> = {}) {
    startTransition(async () => {
      try {
        const result = await action();
        if (!result.ok) {
          const message = friendlyError(result.error);
          if (!options.quietError) toast.error(message);
          options.onError?.(message);
          return;
        }
        if (options.success) toast.success(options.success);
        options.onSuccess?.(result.data);
        if (options.refresh !== false) router.refresh();
      } catch {
        toast.error("Something went wrong. Please try again.");
        options.onError?.("Something went wrong. Please try again.");
      }
    });
  }

  return { pending, run };
}
