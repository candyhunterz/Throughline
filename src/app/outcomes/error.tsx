"use client";

import { RouteError } from "@/components/life/route-error";

export default function Error({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return <RouteError what="Your outcomes" reset={reset} />;
}
