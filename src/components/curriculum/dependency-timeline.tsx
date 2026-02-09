"use client";

import { useMemo } from "react";
import { isPhaseBlocked } from "@/lib/dependency-utils";
import { STATUS_LABELS } from "@/lib/constants";

type TimelinePhase = {
  id: number;
  name: string;
  phaseNumber: number;
  weekStart: number;
  weekEnd: number;
  status: string;
  dependencies: number[];
};

interface DependencyTimelineProps {
  phases: TimelinePhase[];
}

const STATUS_BAR_COLORS: Record<string, { fill: string; stroke: string }> = {
  not_started: { fill: "#71717a", stroke: "#52525b" },
  in_progress: { fill: "#f59e0b", stroke: "#d97706" },
  complete: { fill: "#3b82f6", stroke: "#2563eb" },
};

const BLOCKED_COLOR = { fill: "#3f3f46", stroke: "#52525b" };

const ROW_HEIGHT = 40;
const BAR_HEIGHT = 24;
const LEFT_LABEL_WIDTH = 140;
const RIGHT_PADDING = 24;
const TOP_HEADER = 32;
const WEEK_WIDTH = 48;

export function DependencyTimeline({ phases }: DependencyTimelineProps) {
  const { maxWeek, sortedPhases, svgWidth, svgHeight, phaseRowMap } =
    useMemo(() => {
      const max = Math.max(...phases.map((p) => p.weekEnd), 1);
      const sorted = [...phases].sort(
        (a, b) => a.phaseNumber - b.phaseNumber
      );
      const rowMap = new Map<number, number>();
      sorted.forEach((p, i) => rowMap.set(p.id, i));
      return {
        maxWeek: max,
        sortedPhases: sorted,
        svgWidth: LEFT_LABEL_WIDTH + max * WEEK_WIDTH + RIGHT_PADDING,
        svgHeight: TOP_HEADER + sorted.length * ROW_HEIGHT + 8,
        phaseRowMap: rowMap,
      };
    }, [phases]);

  function weekToX(week: number): number {
    return LEFT_LABEL_WIDTH + (week - 1) * WEEK_WIDTH;
  }

  function rowToY(rowIndex: number): number {
    return TOP_HEADER + rowIndex * ROW_HEIGHT;
  }

  // Generate week markers
  const weekMarkers = Array.from({ length: maxWeek }, (_, i) => i + 1);

  return (
    <div className="w-full max-w-full overflow-x-auto rounded-lg border border-border bg-card">
      <svg
        width={svgWidth}
        height={svgHeight}
        viewBox={`0 0 ${svgWidth} ${svgHeight}`}
        className="block"
      >
        {/* Week header labels */}
        {weekMarkers.map((week) => (
          <text
            key={`wk-${week}`}
            x={weekToX(week) + WEEK_WIDTH / 2}
            y={16}
            textAnchor="middle"
            className="fill-muted-foreground"
            fontSize={10}
            fontFamily="monospace"
          >
            W{week}
          </text>
        ))}

        {/* Week vertical grid lines */}
        {weekMarkers.map((week) => (
          <line
            key={`grid-${week}`}
            x1={weekToX(week)}
            y1={TOP_HEADER - 4}
            x2={weekToX(week)}
            y2={svgHeight}
            stroke="currentColor"
            className="text-border"
            strokeWidth={0.5}
            strokeDasharray="2,4"
          />
        ))}

        {/* Dependency arrows (drawn behind bars) */}
        {sortedPhases.map((phase) =>
          (phase.dependencies || []).map((depId) => {
            const depRow = phaseRowMap.get(depId);
            const phaseRow = phaseRowMap.get(phase.id);
            if (depRow === undefined || phaseRow === undefined) return null;

            const depPhase = phases.find((p) => p.id === depId);
            if (!depPhase) return null;

            // Arrow from end of dependency bar to start of dependent bar
            const x1 = weekToX(depPhase.weekEnd) + WEEK_WIDTH;
            const y1 = rowToY(depRow) + BAR_HEIGHT / 2;
            const x2 = weekToX(phase.weekStart);
            const y2 = rowToY(phaseRow) + BAR_HEIGHT / 2;

            const midX = (x1 + x2) / 2;

            return (
              <g key={`arrow-${depId}-${phase.id}`}>
                <path
                  d={`M ${x1} ${y1} C ${midX} ${y1}, ${midX} ${y2}, ${x2} ${y2}`}
                  fill="none"
                  stroke="#6b7280"
                  strokeWidth={1.5}
                  strokeDasharray="4,3"
                  opacity={0.6}
                />
                {/* Arrowhead */}
                <polygon
                  points={`${x2},${y2} ${x2 - 5},${y2 - 3} ${x2 - 5},${y2 + 3}`}
                  fill="#6b7280"
                  opacity={0.6}
                />
              </g>
            );
          })
        )}

        {/* Phase bars */}
        {sortedPhases.map((phase, rowIndex) => {
          const blocked = isPhaseBlocked(phase, phases);
          const colors = blocked
            ? BLOCKED_COLOR
            : STATUS_BAR_COLORS[phase.status] || STATUS_BAR_COLORS.not_started;

          const x = weekToX(phase.weekStart);
          const width = (phase.weekEnd - phase.weekStart + 1) * WEEK_WIDTH;
          const y = rowToY(rowIndex);

          return (
            <g key={phase.id}>
              {/* Row label */}
              <text
                x={8}
                y={y + BAR_HEIGHT / 2 + 4}
                className="fill-foreground"
                fontSize={11}
                fontFamily="monospace"
              >
                <tspan className="fill-muted-foreground">P{phase.phaseNumber}</tspan>
                {" "}
                {phase.name.length > 12
                  ? phase.name.slice(0, 12) + "..."
                  : phase.name}
              </text>

              {/* Bar */}
              <rect
                x={x}
                y={y}
                width={width}
                height={BAR_HEIGHT}
                rx={4}
                ry={4}
                fill={colors.fill}
                stroke={colors.stroke}
                strokeWidth={1}
                opacity={blocked ? 0.5 : 0.85}
              />

              {/* Bar label */}
              <text
                x={x + width / 2}
                y={y + BAR_HEIGHT / 2 + 3.5}
                textAnchor="middle"
                fill="white"
                fontSize={9}
                fontFamily="monospace"
                opacity={blocked ? 0.6 : 1}
              >
                {STATUS_LABELS[phase.status] ?? phase.status}
              </text>

              {/* Lock icon for blocked phases */}
              {blocked && (
                <g transform={`translate(${x + width - 16}, ${y + 4})`} opacity={0.8}>
                  {/* Lock body */}
                  <rect
                    x={2}
                    y={6}
                    width={12}
                    height={10}
                    rx={2}
                    fill="#ef4444"
                    opacity={0.9}
                  />
                  {/* Lock shackle */}
                  <path
                    d={`M 5 6 V 4 C 5 1, 11 1, 11 4 V 6`}
                    fill="none"
                    stroke="#ef4444"
                    strokeWidth={1.5}
                    strokeLinecap="round"
                    opacity={0.9}
                  />
                </g>
              )}
            </g>
          );
        })}
      </svg>
    </div>
  );
}
