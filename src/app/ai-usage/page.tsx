import type { Metadata } from "next";
import Link from "next/link";
import { Cpu } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { getLifeSession } from "@/components/life/session";
import { EmptyState, PageHeader } from "@/components/life/page-header";
import { getAiUsage } from "@/lib/life/insights";
import { resolvePeriod } from "@/components/life/reviews/period";
import { PeriodNav } from "@/components/life/reviews/period-nav";
import { AiUsageView } from "@/components/life/ai-usage/ai-usage-view";

export const metadata: Metadata = { title: "AI usage · Throughline" };

export default async function AiUsagePage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { actor, timeZone, settings } = await getLifeSession();

  if (!settings.aiUsageEnabled) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-8">
        <PageHeader title="AI usage" />
        <EmptyState
          icon={<Cpu className="h-6 w-6" aria-hidden />}
          title="An optional module, turned off"
          description="When it is on, this page describes how AI-assisted work was spent: production, optimization, exploration and enjoyment, with your own time, AI runtime, agent runs and tokens kept as separate measures. Unknown values stay unknown. You can also describe how you like to divide that effort, as a reflection rather than a target."
          action={
            <Link href="/settings#life-settings" className={buttonVariants({ variant: "outline" })}>
              Turn it on in settings
            </Link>
          }
        />
      </div>
    );
  }

  const resolved = resolvePeriod(await searchParams, timeZone, "monthly");
  const usage = await getAiUsage(actor, { start: resolved.start, end: resolved.end });

  return (
    <div className="mx-auto max-w-5xl px-4 py-8">
      <PageHeader
        title="AI usage"
        description="A description of AI-assisted effort and what it led to. Each measure stands on its own; none are added together."
      />
      <PeriodNav basePath="/ai-usage" resolved={resolved} />
      <AiUsageView usage={usage} noun={resolved.noun} />
    </div>
  );
}
