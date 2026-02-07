"use client";

import { useState, useTransition } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Copy, Check } from "lucide-react";
import { toggleShareLink } from "@/actions/curriculum";
import { toast } from "sonner";

interface ShareDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  curriculumId: number;
  shareToken: string | null;
}

export function ShareDialog({ open, onOpenChange, curriculumId, shareToken: initialToken }: ShareDialogProps) {
  const [isPending, startTransition] = useTransition();
  const [token, setToken] = useState(initialToken);
  const [copied, setCopied] = useState(false);

  const shareUrl = token ? `${typeof window !== "undefined" ? window.location.origin : ""}/share/${token}` : "";

  function handleToggle() {
    startTransition(async () => {
      try {
        const result = await toggleShareLink(curriculumId);
        setToken(result.shareToken);
        toast.success(result.shareToken ? "Sharing enabled" : "Sharing disabled");
      } catch {
        toast.error("Failed to toggle sharing");
      }
    });
  }

  function handleCopy() {
    navigator.clipboard.writeText(shareUrl);
    setCopied(true);
    toast.success("Link copied to clipboard");
    setTimeout(() => setCopied(false), 2000);
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Share Curriculum</DialogTitle>
          <DialogDescription>
            Anyone with the link can view a read-only version of this curriculum.
          </DialogDescription>
        </DialogHeader>

        <div className="flex items-center justify-between py-2">
          <Label htmlFor="share-toggle" className="text-sm">Enable public sharing</Label>
          <Switch
            id="share-toggle"
            checked={!!token}
            onCheckedChange={handleToggle}
            disabled={isPending}
          />
        </div>

        {token && (
          <div className="flex items-center gap-2">
            <Input
              readOnly
              value={shareUrl}
              className="text-sm"
            />
            <Button
              variant="outline"
              size="icon"
              onClick={handleCopy}
              className="shrink-0"
            >
              {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
            </Button>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
