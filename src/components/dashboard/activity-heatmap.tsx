"use client";

import { useMemo } from "react";
import { format, subDays, startOfDay, getDay, addDays } from "date-fns";

interface ActivityHeatmapProps {
  data: { date: string; minutes: number }[];
}

function getIntensity(minutes: number): string {
  if (minutes === 0) return "fill-emerald-900/20";
  if (minutes < 30) return "fill-emerald-700/40";
  if (minutes < 60) return "fill-emerald-500/60";
  if (minutes < 120) return "fill-emerald-400/80";
  return "fill-emerald-300";
}

const DAY_LABELS = ["", "Mon", "", "Wed", "", "Fri", ""];
const CELL_SIZE = 14;
const CELL_GAP = 2;
const CELL_TOTAL = CELL_SIZE + CELL_GAP;
const LEFT_PADDING = 32;
const TOP_PADDING = 20;

export function ActivityHeatmap({ data }: ActivityHeatmapProps) {
  const { grid, monthLabels } = useMemo(() => {
    const dataMap = new Map(data.map((d) => [d.date, d.minutes]));
    const today = startOfDay(new Date());
    const startDate = subDays(today, 182);

    // Align to the previous Monday
    const dayOfWeek = getDay(startDate);
    const mondayOffset = dayOfWeek === 0 ? -6 : 1 - dayOfWeek;
    const alignedStart = addDays(startDate, mondayOffset);

    const cells: { x: number; y: number; date: string; minutes: number }[] = [];
    const months: { label: string; x: number }[] = [];
    let lastMonth = -1;

    let current = alignedStart;
    let col = 0;

    while (current <= today) {
      const dow = getDay(current);
      // Monday=0..Sunday=6 in our grid (getDay: Mon=1..Sun=0)
      const row = dow === 0 ? 6 : dow - 1;

      if (row === 0) {
        const month = current.getMonth();
        if (month !== lastMonth) {
          months.push({
            label: format(current, "MMM"),
            x: LEFT_PADDING + col * CELL_TOTAL,
          });
          lastMonth = month;
        }
      }

      const dateStr = format(current, "yyyy-MM-dd");
      cells.push({
        x: LEFT_PADDING + col * CELL_TOTAL,
        y: TOP_PADDING + row * CELL_TOTAL,
        date: dateStr,
        minutes: dataMap.get(dateStr) ?? 0,
      });

      // Advance to next day; if we wrapped to Monday, increment column
      current = addDays(current, 1);
      const nextDow = getDay(current);
      if (nextDow === 1) col++;
    }

    return { grid: cells, monthLabels: months };
  }, [data]);

  const totalCols = Math.ceil(183 / 7) + 1;
  const svgWidth = LEFT_PADDING + totalCols * CELL_TOTAL + 8;
  const svgHeight = TOP_PADDING + 7 * CELL_TOTAL + 4;

  return (
    <div className="overflow-x-auto max-w-full">
      <svg width={svgWidth} height={svgHeight} className="block">
        {/* Month labels */}
        {monthLabels.map((m, i) => (
          <text
            key={i}
            x={m.x}
            y={12}
            className="fill-muted-foreground text-[10px]"
            fontSize={10}
          >
            {m.label}
          </text>
        ))}

        {/* Day labels */}
        {DAY_LABELS.map((label, i) =>
          label ? (
            <text
              key={i}
              x={0}
              y={TOP_PADDING + i * CELL_TOTAL + CELL_SIZE - 2}
              className="fill-muted-foreground text-[10px]"
              fontSize={10}
            >
              {label}
            </text>
          ) : null
        )}

        {/* Cells */}
        {grid.map((cell, i) => (
          <rect
            key={i}
            x={cell.x}
            y={cell.y}
            width={CELL_SIZE}
            height={CELL_SIZE}
            rx={2}
            className={getIntensity(cell.minutes)}
          >
            <title>
              {format(new Date(cell.date), "MMM d, yyyy")}: {cell.minutes}m
            </title>
          </rect>
        ))}
      </svg>
    </div>
  );
}
