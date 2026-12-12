import { auth } from "@/lib/auth";
import { redirect } from "next/navigation";
import { ProfileDisplay } from "@/components/settings/profile-display";
import { ThemeToggle } from "@/components/settings/theme-toggle";
import { DataManagement } from "@/components/settings/data-management";
import { Separator } from "@/components/ui/separator";
import { getLifeSession } from "@/components/life/session";
import { listApiTokens } from "@/lib/learning/api-token-service";
import { DELETE_CONFIRMATION } from "@/lib/life/data";
import { LifeSettingsForm } from "@/components/settings/life/life-settings-form";
import { AgentAccess } from "@/components/settings/life/agent-access";
import { PrivacyNote } from "@/components/settings/life/privacy-note";
import { LifeData } from "@/components/settings/life/life-data";

function supportedTimeZones(current: string) {
  let zones: string[] = [];
  try {
    zones = Intl.supportedValuesOf("timeZone");
  } catch {
    zones = [];
  }
  for (const zone of ["UTC", current]) if (!zones.includes(zone)) zones = [zone, ...zones];
  return zones;
}

export default async function SettingsPage() {
  const session = await auth();
  if (!session?.user) redirect("/login");

  const { userId, settings, timeZone } = await getLifeSession();
  const tokens = await listApiTokens(userId);

  return (
    <div className="mx-auto max-w-2xl px-4 py-8">
      <h1 className="font-mono text-2xl font-bold tracking-tight mb-2">Settings</h1>
      <p className="text-sm text-muted-foreground mb-8">Manage your profile and preferences</p>

      <div className="space-y-8">
        <ProfileDisplay user={session.user} />
        <Separator />
        <ThemeToggle />
        <Separator />
        <LifeSettingsForm
          key={settings.updatedAt.toISOString()}
          initial={{
            timeZone,
            aiUsageEnabled: settings.aiUsageEnabled,
            reviewsEnabled: settings.reviewsEnabled,
            allocationEnabled: settings.allocationEnabled,
            allocationProduction: settings.allocationProduction,
            allocationOptimization: settings.allocationOptimization,
            allocationExploration: settings.allocationExploration,
            inactiveThreadDays: settings.inactiveThreadDays,
            agentsMayDirectlyUpdate: settings.agentsMayDirectlyUpdate,
          }}
          timeZones={supportedTimeZones(timeZone)}
        />
        <Separator />
        <AgentAccess
          tokens={tokens.map((token) => ({
            id: token.id,
            label: token.label,
            scopes: token.scopes,
            createdAt: token.createdAt.toISOString(),
            lastUsedAt: token.lastUsedAt ? token.lastUsedAt.toISOString() : null,
          }))}
          timeZone={timeZone}
        />
        <Separator />
        <PrivacyNote />
        <Separator />
        <DataManagement />
        <Separator />
        <LifeData confirmationPhrase={DELETE_CONFIRMATION} />
      </div>
    </div>
  );
}
