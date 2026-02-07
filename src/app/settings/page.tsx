import { auth } from "@/lib/auth";
import { redirect } from "next/navigation";
import { ProfileDisplay } from "@/components/settings/profile-display";
import { ThemeToggle } from "@/components/settings/theme-toggle";
import { DataManagement } from "@/components/settings/data-management";
import { Separator } from "@/components/ui/separator";

export default async function SettingsPage() {
  const session = await auth();
  if (!session?.user) redirect("/login");

  return (
    <div className="mx-auto max-w-2xl px-4 py-8">
      <h1 className="font-mono text-2xl font-bold tracking-tight mb-2">Settings</h1>
      <p className="text-sm text-muted-foreground mb-8">Manage your profile and preferences</p>

      <div className="space-y-8">
        <ProfileDisplay user={session.user} />
        <Separator />
        <ThemeToggle />
        <Separator />
        <DataManagement />
      </div>
    </div>
  );
}
