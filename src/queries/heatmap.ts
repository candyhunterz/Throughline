import { prisma } from "@/lib/prisma";
import { requireAuth } from "@/lib/auth-helpers";
import { subDays, startOfDay, format } from "date-fns";

export type HeatmapEntry = {
  date: string;
  minutes: number;
};

export async function getHeatmapData(): Promise<HeatmapEntry[]> {
  const userId = await requireAuth();

  const since = startOfDay(subDays(new Date(), 182));

  const logs = await prisma.timeLog.groupBy({
    by: ["date"],
    where: {
      curriculum: { userId },
      date: { gte: since },
    },
    _sum: { minutes: true },
  });

  return logs.map((log) => ({
    date: format(log.date, "yyyy-MM-dd"),
    minutes: log._sum.minutes ?? 0,
  }));
}
