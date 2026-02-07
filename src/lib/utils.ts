import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";
import { differenceInWeeks, differenceInCalendarDays, startOfDay } from "date-fns";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function formatMinutesToHours(minutes: number): string {
  const hours = Math.floor(minutes / 60);
  const mins = minutes % 60;
  if (hours === 0) return `${mins}m`;
  if (mins === 0) return `${hours}h`;
  return `${hours}h ${mins}m`;
}

export function calculateCurrentWeek(startDate: Date | null | undefined): number {
  if (!startDate) return 0;
  return Math.max(1, differenceInWeeks(new Date(), startDate) + 1);
}

export function getCurriculumColorStyles(color: string, isDark: boolean) {
  return {
    accent: color,
    bg: isDark ? `${color}20` : `${color}15`,
    border: isDark ? `${color}40` : `${color}30`,
    text: isDark ? color : `${color}dd`,
  };
}

export function calculateStreak(dates: Date[]): number {
  if (dates.length === 0) return 0;

  const uniqueDays = [...new Set(dates.map((d) => startOfDay(d).getTime()))]
    .sort((a, b) => b - a);

  const today = startOfDay(new Date()).getTime();
  const yesterday = today - 86400000;

  if (uniqueDays[0] !== today && uniqueDays[0] !== yesterday) return 0;

  let streak = 1;
  for (let i = 1; i < uniqueDays.length; i++) {
    const diff = differenceInCalendarDays(new Date(uniqueDays[i - 1]), new Date(uniqueDays[i]));
    if (diff === 1) {
      streak++;
    } else {
      break;
    }
  }

  return streak;
}
