import { getFriendRequestCount } from "@/queries/friends";

export async function FriendRequestsBadge() {
  const count = await getFriendRequestCount();

  if (count === 0) return null;

  return (
    <span className="absolute -top-1 -right-1 flex h-4 w-4 items-center justify-center rounded-full bg-rose-500 text-[10px] font-bold text-white">
      {count}
    </span>
  );
}
