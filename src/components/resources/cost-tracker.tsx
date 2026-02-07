"use client";

import { Card } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { DollarSign } from "lucide-react";

interface CostSummary {
  id: number;
  name: string;
  color: string;
  budget: number | null;
  totalCost: number;
  spentCost: number;
}

interface CostTrackerProps {
  costSummary: CostSummary[];
}

export function CostTracker({ costSummary }: CostTrackerProps) {
  const globalTotal = costSummary.reduce((sum, c) => sum + c.totalCost, 0);
  const globalSpent = costSummary.reduce((sum, c) => sum + c.spentCost, 0);

  if (costSummary.length === 0) return null;

  return (
    <div className="mb-8">
      <div className="flex items-center gap-2 mb-4">
        <DollarSign className="h-5 w-5 text-green-500" />
        <h2 className="font-mono text-lg font-semibold">Cost Tracker</h2>
        <span className="text-sm text-muted-foreground">
          ${globalSpent.toFixed(0)} spent of ${globalTotal.toFixed(0)} total
        </span>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
        {costSummary.map((c) => {
          const budgetPercent = c.budget ? (c.spentCost / c.budget) * 100 : 0;
          return (
            <Card key={c.id} className="p-3">
              <div className="flex items-center gap-2 mb-2">
                <span
                  className="w-2.5 h-2.5 rounded-full shrink-0"
                  style={{ backgroundColor: c.color }}
                />
                <span className="text-sm font-medium truncate">{c.name}</span>
              </div>
              <div className="flex justify-between text-xs text-muted-foreground mb-1">
                <span>${c.spentCost.toFixed(0)} spent</span>
                {c.budget ? (
                  <span>${c.budget.toFixed(0)} budget</span>
                ) : (
                  <span>${c.totalCost.toFixed(0)} total</span>
                )}
              </div>
              {c.budget && (
                <Progress value={Math.min(budgetPercent, 100)} className="h-1.5" />
              )}
            </Card>
          );
        })}
      </div>
    </div>
  );
}
