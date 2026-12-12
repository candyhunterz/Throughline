import { HeaderSkeleton, LoadingLabel } from "@/components/life/threads/route-skeletons";
import { Skeleton } from "@/components/ui/skeleton";

export default function Loading() {
  return (
    <div className="mx-auto max-w-6xl px-4 py-8">
      <LoadingLabel />
      <HeaderSkeleton />
      <div className="mb-8 space-y-3">
        <Skeleton className="h-7 w-full max-w-xl" />
        <Skeleton className="h-7 w-full max-w-lg" />
      </div>
      <Skeleton className="mb-3 h-4 w-32" />
      <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
        {Array.from({ length: 6 }, (_, index) => (
          <Skeleton key={index} className="h-28" />
        ))}
      </div>
    </div>
  );
}
