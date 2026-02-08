"use client";

import { useState, useTransition } from "react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { UserPlus, Copy, Check, Link } from "lucide-react";
import { sendFriendRequest, generateFriendInvite } from "@/actions/friend";
import { toast } from "sonner";

export function AddFriendDialog() {
  const [open, setOpen] = useState(false);
  const [isPending, startTransition] = useTransition();
  const [email, setEmail] = useState("");
  const [inviteLink, setInviteLink] = useState("");
  const [copied, setCopied] = useState(false);

  function handleSendRequest() {
    if (!email.trim()) {
      toast.error("Enter an email address");
      return;
    }
    startTransition(async () => {
      try {
        await sendFriendRequest(email.trim());
        toast.success("Friend request sent!");
        setEmail("");
      } catch (e) {
        toast.error(e instanceof Error ? e.message : "Failed to send request");
      }
    });
  }

  function handleGenerateLink() {
    startTransition(async () => {
      try {
        const token = await generateFriendInvite();
        const link = `${window.location.origin}/invite/${token}`;
        setInviteLink(link);
      } catch {
        toast.error("Failed to generate invite link");
      }
    });
  }

  function handleCopy() {
    navigator.clipboard.writeText(inviteLink);
    setCopied(true);
    toast.success("Link copied!");
    setTimeout(() => setCopied(false), 2000);
  }

  return (
    <Dialog open={open} onOpenChange={(v) => { setOpen(v); if (!v) { setInviteLink(""); setCopied(false); } }}>
      <DialogTrigger asChild>
        <Button variant="outline" size="sm">
          <UserPlus className="mr-2 h-4 w-4" />
          Add Friend
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-sm">
        <DialogHeader>
          <DialogTitle className="font-mono">Add a Friend</DialogTitle>
        </DialogHeader>

        <div className="space-y-6">
          <div className="space-y-3">
            <Label>Search by email</Label>
            <div className="flex gap-2">
              <Input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="friend@example.com"
                onKeyDown={(e) => e.key === "Enter" && (e.preventDefault(), handleSendRequest())}
              />
              <Button
                onClick={handleSendRequest}
                disabled={isPending || !email.trim()}
                size="default"
              >
                Send
              </Button>
            </div>
          </div>

          <div className="relative">
            <div className="absolute inset-0 flex items-center">
              <span className="w-full border-t border-border" />
            </div>
            <div className="relative flex justify-center text-xs uppercase">
              <span className="bg-background px-2 text-muted-foreground">or</span>
            </div>
          </div>

          <div className="space-y-3">
            <Label>Share an invite link</Label>
            {inviteLink ? (
              <div className="flex gap-2">
                <Input value={inviteLink} readOnly className="text-xs" />
                <Button variant="outline" size="icon" onClick={handleCopy}>
                  {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
                </Button>
              </div>
            ) : (
              <Button
                variant="outline"
                className="w-full"
                onClick={handleGenerateLink}
                disabled={isPending}
              >
                <Link className="mr-2 h-4 w-4" />
                Generate Invite Link
              </Button>
            )}
            <p className="text-xs text-muted-foreground">
              Link expires in 7 days
            </p>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
