import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { getLifeSession } from "@/components/life/session";
import { PageHeader } from "@/components/life/page-header";
import { listDomains } from "@/lib/life/domains";
import { DomainManager } from "@/components/life/threads/domain-manager";

export const metadata: Metadata = { title: "Domains · Throughline" };

export default async function DomainsPage() {
  const { actor } = await getLifeSession();
  const domains = await listDomains(actor, { includeArchived: true });

  return (
    <div className="mx-auto max-w-3xl px-4 py-8">
      <Link
        href="/threads"
        className="mb-4 inline-flex items-center gap-1 rounded-md text-sm text-muted-foreground outline-none hover:text-foreground focus-visible:ring-[3px] focus-visible:ring-ring/50"
      >
        <ArrowLeft className="h-3 w-3" aria-hidden /> Threads
      </Link>
      <PageHeader
        title="Domains"
        description="The broad areas of your life that threads can belong to. Name them your way, give them a colour, put them in an order that feels right."
      />
      <DomainManager domains={domains} />
    </div>
  );
}
