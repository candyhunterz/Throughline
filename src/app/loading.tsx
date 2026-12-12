import { HeaderSkeleton, ListSkeleton, LoadingLabel } from "@/components/life/threads/route-skeletons";
import { Skeleton } from "@/components/ui/skeleton";

export default function Loading() {
  return (
    <div className="mx-auto max-w-6xl px-4 py-8">
      <LoadingLabel />
      <HeaderSkeleton />
      <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="space-y-8">
          <div>
            <Skeleton className="mb-3 h-4 w-36" />
            <ListSkeleton rows={4} />
          </div>
          <div>
            <Skeleton className="mb-3 h-4 w-44" />
            <ListSkeleton rows={3} className="h-12" />
          </div>
        </div>
        <div className="space-y-8">
          <Skeleton className="h-36" />
          <Skeleton className="h-28" />
          <Skeleton className="h-20" />
        </div>
      </div>
    </div>
  );
}
