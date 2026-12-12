import { ListSkeleton, LoadingLabel } from "@/components/life/threads/route-skeletons";
import { Skeleton } from "@/components/ui/skeleton";

export default function Loading() {
  return (
    <div className="mx-auto max-w-6xl px-4 py-8">
      <LoadingLabel />
      <Skeleton className="mb-4 h-4 w-20" />
      <Skeleton className="mb-3 h-8 w-80 max-w-full" />
      <Skeleton className="mb-8 h-4 w-56" />
      <div className="grid gap-10 lg:grid-cols-[minmax(0,1fr)_18rem]">
        <div className="space-y-6">
          <Skeleton className="h-12" />
          <Skeleton className="h-20" />
          <ListSkeleton rows={3} className="h-24" />
        </div>
        <Skeleton className="h-96" />
      </div>
    </div>
  );
}
