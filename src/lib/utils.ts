import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";
import { differenceInWeeks } from "date-fns";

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
