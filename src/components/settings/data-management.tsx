"use client";

import { useState, useTransition, useRef } from "react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Download, Upload } from "lucide-react";
import { exportUserData, importUserData } from "@/actions/settings";
import { toast } from "sonner";

export function DataManagement() {
  const [isPending, startTransition] = useTransition();
  const fileInputRef = useRef<HTMLInputElement>(null);

  function handleExport() {
    startTransition(async () => {
      try {
        const data = await exportUserData();
        const blob = new Blob([data], { type: "application/json" });
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = `throughline-export-${new Date().toISOString().split("T")[0]}.json`;
        a.click();
        URL.revokeObjectURL(url);
        toast.success("Data exported");
      } catch {
        toast.error("Failed to export data");
      }
    });
  }

  function handleImport(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!confirm("This will import curriculums from the file. Existing data will not be affected. Continue?")) {
      if (fileInputRef.current) fileInputRef.current.value = "";
      return;
    }

    const reader = new FileReader();
    reader.onload = (event) => {
      const jsonData = event.target?.result as string;
      startTransition(async () => {
        try {
          await importUserData(jsonData);
          toast.success("Data imported successfully");
        } catch {
          toast.error("Failed to import data. Check file format.");
        }
        if (fileInputRef.current) fileInputRef.current.value = "";
      });
    };
    reader.readAsText(file);
  }

  return (
    <div>
      <h2 className="font-mono text-lg font-semibold mb-4">Data Management</h2>
      <Card className="p-6 space-y-4">
        <div>
          <p className="text-sm mb-3">Export or import your curriculum data as JSON for backup or migration.</p>
        </div>

        <div className="flex gap-3">
          <Button variant="outline" onClick={handleExport} disabled={isPending}>
            <Download className="mr-2 h-4 w-4" />
            {isPending ? "Exporting..." : "Export Data"}
          </Button>

          <div>
            <input
              ref={fileInputRef}
              type="file"
              accept=".json"
              onChange={handleImport}
              className="hidden"
              id="import-file"
            />
            <Button
              variant="outline"
              onClick={() => fileInputRef.current?.click()}
              disabled={isPending}
            >
              <Upload className="mr-2 h-4 w-4" />
              {isPending ? "Importing..." : "Import Data"}
            </Button>
          </div>
        </div>
      </Card>
    </div>
  );
}
