import { HeaderSkeleton, ListSkeleton, LoadingLabel } from "@/components/life/threads/route-skeletons";

export default function Loading() {
  return (
    <div className="mx-auto max-w-3xl px-4 py-8">
      <LoadingLabel />
      <HeaderSkeleton />
      <ListSkeleton rows={3} className="h-36" />
    </div>
  );
}
