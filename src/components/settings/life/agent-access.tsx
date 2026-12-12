"use client";

import { useId, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { AlertTriangle, Check, Copy, KeyRound, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { friendlyError } from "@/components/life/friendly-error";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { createApiTokenAction, revokeApiTokenAction } from "@/actions/life";
import { API_TOKEN_SCOPES, SCOPE_DESCRIPTIONS, type ApiTokenScope } from "@/lib/api/scopes";
import { formatLifeDate } from "@/components/life/format";

export type TokenRow = {
  id: string;
  label: string;
  scopes: string[];
  createdAt: string;
  lastUsedAt: string | null;
};

const DEFAULT_SCOPES: ApiTokenScope[] = ["life:read"];

export function AgentAccess({ tokens, timeZone }: { tokens: TokenRow[]; timeZone: string }) {
  const id = useId();
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [label, setLabel] = useState("");
  const [scopes, setScopes] = useState<ApiTokenScope[]>(DEFAULT_SCOPES);
  const [created, setCreated] = useState<{ label: string; token: string } | null>(null);
  const [copied, setCopied] = useState(false);
  const [revoking, setRevoking] = useState<TokenRow | null>(null);

  function create(event: React.FormEvent) {
    event.preventDefault();
    if (!label.trim()) return toast.error("Give the token a name you'll recognise, like the agent that will use it");
    if (scopes.length === 0) return toast.error("Choose at least one permission");
    startTransition(async () => {
      const result = await createApiTokenAction({ label: label.trim(), scopes });
      if (!result.ok) return void toast.error(friendlyError(result.error));
      setCreated({ label: result.data.apiToken.label, token: result.data.token });
      setCopied(false);
      setLabel("");
      setScopes(DEFAULT_SCOPES);
      router.refresh();
    });
  }

  async function copy() {
    if (!created) return;
    try {
      await navigator.clipboard.writeText(created.token);
      setCopied(true);
      toast.success("Token copied");
    } catch {
      toast.error("Couldn't copy. Select the token and copy it by hand.");
    }
  }

  function revoke(token: TokenRow) {
    startTransition(async () => {
      const result = await revokeApiTokenAction(token.id);
      if (!result.ok) return void toast.error(friendlyError(result.error));
      toast.success(`“${token.label}” can no longer reach your data`);
      setRevoking(null);
      router.refresh();
    });
  }

  return (
    <section id="agent-access" aria-labelledby={`${id}-heading`} className="scroll-mt-20">
      <h2 id={`${id}-heading`} className="mb-1 font-mono text-lg font-semibold">
        Agent access
      </h2>
      <p className="mb-4 text-sm text-muted-foreground">
        Tokens let your own agents read and report to Throughline. Give each agent its own token with only the permissions it
        needs. Agents can report and propose; only you can confirm.
      </p>

      <Card className="space-y-6 p-6">
        {created ? (
          <div className="space-y-3 rounded-md border border-amber-500/50 bg-amber-500/5 p-4" role="status">
            <p className="flex items-center gap-2 text-sm font-medium">
              <AlertTriangle className="h-4 w-4 text-amber-600 dark:text-amber-400" aria-hidden />
              Copy the token for “{created.label}” now. It will not be shown again.
            </p>
            <div className="flex flex-col gap-2 sm:flex-row">
              <Input
                readOnly
                value={created.token}
                aria-label={`New token for ${created.label}`}
                className="font-mono text-xs"
                onFocus={(event) => event.currentTarget.select()}
              />
              <Button type="button" variant="outline" onClick={copy}>
                {copied ? <Check /> : <Copy />}
                {copied ? "Copied" : "Copy"}
              </Button>
            </div>
            <p className="text-xs text-muted-foreground">
              Store it where your agent keeps its secrets. Anyone holding it can act with these permissions until you revoke it.
            </p>
            <Button type="button" size="sm" onClick={() => setCreated(null)}>
              I&apos;ve saved it
            </Button>
          </div>
        ) : null}

        <form onSubmit={create} className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor={`${id}-label`}>Token name</Label>
            <Input
              id={`${id}-label`}
              value={label}
              onChange={(event) => setLabel(event.target.value)}
              placeholder="e.g. Weekly journaling agent"
              maxLength={100}
            />
          </div>
          <fieldset className="space-y-2">
            <legend className="text-sm font-medium">Permissions</legend>
            <ul className="space-y-2">
              {API_TOKEN_SCOPES.map((scope) => {
                const checkboxId = `${id}-scope-${scope}`;
                return (
                  <li key={scope} className="flex items-start gap-3">
                    <Checkbox
                      id={checkboxId}
                      className="mt-0.5"
                      checked={scopes.includes(scope)}
                      onCheckedChange={(value) =>
                        setScopes((current) => (value === true ? [...current, scope] : current.filter((item) => item !== scope)))
                      }
                      aria-describedby={`${checkboxId}-description`}
                    />
                    <div>
                      <Label htmlFor={checkboxId} className="font-mono text-xs">
                        {scope}
                      </Label>
                      <p id={`${checkboxId}-description`} className="text-xs text-muted-foreground">
                        {SCOPE_DESCRIPTIONS[scope]}
                      </p>
                    </div>
                  </li>
                );
              })}
            </ul>
            <p className="text-xs text-muted-foreground">
              Records you mark private are never shared with any token, whatever its permissions.
            </p>
          </fieldset>
          <div className="flex justify-end">
            <Button type="submit" disabled={isPending}>
              <KeyRound /> {isPending ? "Creating…" : "Create token"}
            </Button>
          </div>
        </form>

        <div className="space-y-3">
          <h3 className="text-sm font-medium">Active tokens</h3>
          {tokens.length === 0 ? (
            <p className="text-sm text-muted-foreground">No tokens yet. No agent can reach your data.</p>
          ) : (
            <ul className="divide-y rounded-md border">
              {tokens.map((token) => (
                <li key={token.id} className="flex flex-col gap-3 p-3 sm:flex-row sm:items-start sm:justify-between">
                  <div className="min-w-0 space-y-1.5">
                    <p className="font-medium">{token.label}</p>
                    <div className="flex flex-wrap gap-1">
                      {token.scopes.map((scope) => (
                        <Badge key={scope} variant="outline" className="font-mono text-[11px] font-normal">
                          {scope}
                        </Badge>
                      ))}
                    </div>
                    <p className="text-xs text-muted-foreground">
                      Created {formatLifeDate(token.createdAt, timeZone)} ·{" "}
                      {token.lastUsedAt ? `last used ${formatLifeDate(token.lastUsedAt, timeZone)}` : "never used"}
                    </p>
                  </div>
                  <Button
                    variant="ghost"
                    size="sm"
                    className="self-start text-destructive hover:text-destructive"
                    onClick={() => setRevoking(token)}
                    aria-label={`Revoke ${token.label}`}
                  >
                    <Trash2 /> Revoke
                  </Button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </Card>

      <Dialog open={revoking !== null} onOpenChange={(open) => !open && setRevoking(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Revoke “{revoking?.label}”?</DialogTitle>
            <DialogDescription>
              Any agent using this token loses access straight away. What it already recorded stays, attributed to it.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setRevoking(null)} disabled={isPending}>
              Keep it
            </Button>
            <Button variant="destructive" onClick={() => revoking && revoke(revoking)} disabled={isPending}>
              {isPending ? "Revoking…" : "Revoke"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </section>
  );
}
