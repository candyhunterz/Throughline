import { Skeleton } from "@/components/ui/skeleton";
import { Separator } from "@/components/ui/separator";

export default function Loading() {
  return (
    <div className="mx-auto max-w-4xl px-4 py-8">
      <Skeleton className="h-4 w-40 mb-4" />
      <div className="flex items-start justify-between mb-4">
        <div>
          <Skeleton className="h-4 w-24 mb-2" />
          <Skeleton className="h-8 w-64 mb-2" />
          <Skeleton className="h-4 w-48" />
        </div>
        <Skeleton className="h-9 w-36" />
      </div>
      <Skeleton className="h-20 w-full mb-8" />

      <Skeleton className="h-6 w-16 mb-4" />
      <div className="space-y-2 mb-8">
        <Skeleton className="h-10" />
        <Skeleton className="h-10" />
        <Skeleton className="h-10" />
        <Skeleton className="h-10" />
      </div>

      <Separator className="my-8" />

      <Skeleton className="h-6 w-24 mb-4" />
      <div className="space-y-2 mb-8">
        <Skeleton className="h-10" />
        <Skeleton className="h-10" />
      </div>

      <Separator className="my-8" />

      <Skeleton className="h-6 w-16 mb-4" />
      <Skeleton className="h-32" />
    </div>
  );
}
