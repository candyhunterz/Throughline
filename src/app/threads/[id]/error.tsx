"use client";

import { LifeRouteError } from "@/components/life/threads/route-states";

export default function Error({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return <LifeRouteError title="This thread could not load" reset={reset} back={{ href: "/threads", label: "All threads" }} />;
}
