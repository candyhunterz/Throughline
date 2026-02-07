import { getScheduleEntries, getActiveCurriculumsForFilter } from "@/queries/schedule";
import { WeekCalendar } from "@/components/schedule/week-calendar";

interface PageProps {
  searchParams: Promise<{ week?: string }>;
}

export default async function SchedulePage({ searchParams }: PageProps) {
  const { week } = await searchParams;
  const weekOffset = week ? parseInt(week) : 0;

  const [entries, curriculums] = await Promise.all([
    getScheduleEntries(weekOffset),
    getActiveCurriculumsForFilter(),
  ]);

  return (
    <div className="mx-auto max-w-7xl px-4 py-8">
      <h1 className="font-mono text-2xl font-bold tracking-tight mb-2">Schedule</h1>
      <p className="text-sm text-muted-foreground mb-8">Weekly time log overview across all curriculums</p>

      <WeekCalendar
        entries={entries}
        curriculums={curriculums}
        weekOffset={weekOffset}
      />
    </div>
  );
}
