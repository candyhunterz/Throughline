"use client";

import { useTheme } from "next-themes";
import { Card } from "@/components/ui/card";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import { Moon, Sun } from "lucide-react";

export function ThemeToggle() {
  const { theme, setTheme } = useTheme();

  return (
    <div>
      <h2 className="font-mono text-lg font-semibold mb-4">Appearance</h2>
      <Card className="p-6">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            {theme === "dark" ? (
              <Moon className="h-5 w-5 text-muted-foreground" />
            ) : (
              <Sun className="h-5 w-5 text-muted-foreground" />
            )}
            <div>
              <Label htmlFor="theme-dark-mode" className="text-sm font-medium">Dark mode</Label>
              <p id="theme-dark-mode-hint" className="text-xs text-muted-foreground">Toggle between light and dark themes</p>
            </div>
          </div>
          <Switch
            id="theme-dark-mode"
            aria-describedby="theme-dark-mode-hint"
            checked={theme === "dark"}
            onCheckedChange={(checked) => setTheme(checked ? "dark" : "light")}
          />
        </div>
      </Card>
    </div>
  );
}
