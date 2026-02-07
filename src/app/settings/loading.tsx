import { Skeleton } from "@/components/ui/skeleton";
import { Separator } from "@/components/ui/separator";

export default function Loading() {
  return (
    <div className="mx-auto max-w-2xl px-4 py-8">
      <Skeleton className="h-8 w-28 mb-2" />
      <Skeleton className="h-4 w-56 mb-8" />

      <Skeleton className="h-6 w-16 mb-4" />
      <Skeleton className="h-40 mb-8" />

      <Separator className="my-8" />

      <Skeleton className="h-6 w-24 mb-4" />
      <Skeleton className="h-20 mb-8" />

      <Separator className="my-8" />

      <Skeleton className="h-6 w-36 mb-4" />
      <Skeleton className="h-32" />
    </div>
  );
}
