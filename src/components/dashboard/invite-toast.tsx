"use client";

import { useEffect } from "react";
import { useSearchParams, useRouter } from "next/navigation";
import { toast } from "sonner";

export function InviteToast() {
  const searchParams = useSearchParams();
  const router = useRouter();

  useEffect(() => {
    const accepted = searchParams.get("invite_accepted");
    const error = searchParams.get("invite_error");

    if (accepted) {
      toast.success("Friend added successfully!");
      router.replace("/learning", { scroll: false });
    } else if (error) {
      toast.error(error);
      router.replace("/learning", { scroll: false });
    }
  }, [searchParams, router]);

  return null;
}
