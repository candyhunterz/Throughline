import Link from "next/link";
import { Button } from "@/components/ui/button";

export default function ThreadNotFound() {
  return (
    <div className="flex min-h-[60vh] flex-col items-center justify-center px-4 text-center">
      <h1 className="mb-2 font-mono text-2xl font-bold">This thread is not here</h1>
      <p className="mb-6 max-w-md text-muted-foreground">It may have been deleted, or the link is not quite right.</p>
      <Button asChild>
        <Link href="/threads">All threads</Link>
      </Button>
    </div>
  );
}
