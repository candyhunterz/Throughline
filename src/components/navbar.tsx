"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { signOut } from "next-auth/react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Sheet, SheetClose, SheetContent, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { cn } from "@/lib/utils";
import {
  Home,
  Spool,
  Sprout,
  History,
  NotebookPen,
  GraduationCap,
  Calendar,
  BookOpen,
  Sparkles,
  Settings,
  LogOut,
  Menu,
  Search,
  Inbox,
  type LucideIcon,
} from "lucide-react";

type NavLink = {
  href: string;
  label: string;
  icon: LucideIcon;
  /** Other path prefixes that count as being in this section. */
  also?: string[];
};

const LEARNING_HREF = "/learning";

/** Reached from Learning; listed under it in the mobile menu. */
const LEARNING_SUBLINKS: NavLink[] = [
  { href: "/schedule", label: "Schedule", icon: Calendar },
  { href: "/resources", label: "Resources", icon: BookOpen },
];

function buildLinks(aiUsageEnabled: boolean): NavLink[] {
  return [
    { href: "/", label: "Overview", icon: Home },
    { href: "/threads", label: "Threads", icon: Spool },
    { href: "/outcomes", label: "Outcomes", icon: Sprout },
    { href: "/timeline", label: "Timeline", icon: History },
    { href: "/reviews", label: "Reviews", icon: NotebookPen },
    {
      href: LEARNING_HREF,
      label: "Learning",
      icon: GraduationCap,
      also: ["/curriculum", "/schedule", "/resources", "/friend"],
    },
    ...(aiUsageEnabled ? [{ href: "/ai-usage", label: "AI usage", icon: Sparkles }] : []),
    { href: "/settings", label: "Settings", icon: Settings },
  ];
}

function matches(pathname: string, prefix: string) {
  return pathname === prefix || pathname.startsWith(`${prefix}/`);
}

function isActive(pathname: string, link: NavLink, also = link.also ?? []) {
  if (link.href === "/") return pathname === "/";
  return matches(pathname, link.href) || also.some((prefix) => matches(pathname, prefix));
}

interface NavbarProps {
  user: {
    name?: string | null;
    email?: string | null;
    image?: string | null;
  };
  /** Agent reports and proposals that wait for the person. */
  pendingCount?: number;
  aiUsageEnabled?: boolean;
}

const linkBase =
  "flex items-center gap-2 rounded-md text-sm transition-colors outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50 active:bg-accent/70";
const linkTone = (active: boolean) =>
  active ? "bg-accent text-accent-foreground" : "text-muted-foreground hover:bg-accent hover:text-accent-foreground";

/** A quiet marker that something is waiting. The count is there for screen readers, not as a tally. */
function WaitingDot({ count }: { count: number }) {
  return (
    <>
      <span className="h-2 w-2 shrink-0 rounded-full bg-primary" aria-hidden />
      <span className="sr-only">
        {count} {count === 1 ? "item" : "items"} waiting
      </span>
    </>
  );
}

export function Navbar({ user, pendingCount = 0, aiUsageEnabled = false }: NavbarProps) {
  const pathname = usePathname();
  const navLinks = buildLinks(aiUsageEnabled);
  const pendingActive = matches(pathname, "/pending");
  const pendingLabel = `Waiting for you: ${pendingCount} ${pendingCount === 1 ? "item" : "items"}`;

  const initials =
    user.name
      ?.split(" ")
      .map((n) => n[0])
      .join("")
      .toUpperCase() || "U";

  return (
    <nav
      aria-label="Main"
      className="fixed top-0 left-0 right-0 z-50 h-16 border-b border-border bg-background/80 backdrop-blur-sm"
    >
      <div className="mx-auto flex h-full max-w-7xl items-center justify-between gap-2 px-4">
        <div className="flex min-w-0 items-center gap-6">
          <Link
            href="/"
            className="shrink-0 rounded-md font-mono text-lg font-bold tracking-tight text-primary outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
          >
            Throughline
          </Link>

          <div className="hidden items-center gap-0.5 lg:flex">
            {navLinks.map((link) => {
              const active = isActive(pathname, link);
              return (
                <Link
                  key={link.href}
                  href={link.href}
                  aria-current={active ? "page" : undefined}
                  className={cn(linkBase, "px-2.5 py-2 xl:px-3", linkTone(active))}
                >
                  <link.icon className="h-4 w-4" aria-hidden />
                  {link.label}
                </Link>
              );
            })}
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-1 sm:gap-3">
          {pendingCount > 0 ? (
            <Link
              href="/pending"
              aria-label={pendingLabel}
              title={pendingLabel}
              aria-current={pendingActive ? "page" : undefined}
              className={cn(linkBase, "px-2.5 py-2", linkTone(pendingActive))}
            >
              <Inbox className="h-4 w-4" aria-hidden />
              <span className="hidden sm:inline lg:hidden 2xl:inline">Waiting for you</span>
              <WaitingDot count={pendingCount} />
            </Link>
          ) : null}
          <Button
            variant="ghost"
            size="icon"
            className="lg:hidden"
            onClick={() => window.dispatchEvent(new CustomEvent("open-command-palette"))}
            aria-label="Search"
          >
            <Search className="h-5 w-5" />
          </Button>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" className="relative h-9 w-9 rounded-full" aria-label="Account menu">
                <Avatar className="h-9 w-9">
                  <AvatarImage src={user.image || undefined} alt={user.name || "User"} />
                  <AvatarFallback className="bg-primary/10 text-primary text-xs">{initials}</AvatarFallback>
                </Avatar>
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-56">
              <div className="flex items-center gap-2 px-2 py-1.5">
                <div className="flex flex-col space-y-0.5">
                  <p className="text-sm font-medium">{user.name}</p>
                  <p className="text-xs text-muted-foreground">{user.email}</p>
                </div>
              </div>
              <DropdownMenuSeparator />
              <DropdownMenuItem asChild>
                <Link href="/settings" className="cursor-pointer">
                  <Settings className="mr-2 h-4 w-4" />
                  Settings
                </Link>
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem
                className="cursor-pointer text-destructive focus:text-destructive"
                onClick={() => signOut({ callbackUrl: "/login" })}
              >
                <LogOut className="mr-2 h-4 w-4" />
                Sign out
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>

          <Sheet>
            <SheetTrigger asChild>
              <Button variant="ghost" size="icon" className="lg:hidden" aria-label="Open menu">
                <Menu className="h-5 w-5" />
              </Button>
            </SheetTrigger>
            <SheetContent side="right" className="w-64 overflow-y-auto">
              <SheetTitle className="sr-only">Navigation</SheetTitle>
              <div className="mt-8 flex flex-col gap-1 px-2 pb-6">
                {pendingCount > 0 ? (
                  <SheetClose asChild>
                    <Link
                      href="/pending"
                      aria-current={pendingActive ? "page" : undefined}
                      className={cn(linkBase, "mb-2 gap-3 px-3 py-2.5", linkTone(pendingActive))}
                    >
                      <Inbox className="h-4 w-4" aria-hidden />
                      <span className="flex-1">Waiting for you</span>
                      <WaitingDot count={pendingCount} />
                    </Link>
                  </SheetClose>
                ) : null}
                {navLinks.map((link) => {
                  const isLearning = link.href === LEARNING_HREF;
                  // In the menu, Schedule and Resources have their own rows under Learning.
                  const active = isActive(pathname, link, isLearning ? ["/curriculum", "/friend"] : link.also);
                  return (
                    <div key={link.href} className="flex flex-col gap-1">
                      <SheetClose asChild>
                        <Link
                          href={link.href}
                          aria-current={active ? "page" : undefined}
                          className={cn(linkBase, "gap-3 px-3 py-2.5", linkTone(active))}
                        >
                          <link.icon className="h-4 w-4" aria-hidden />
                          {link.label}
                        </Link>
                      </SheetClose>
                      {isLearning
                        ? LEARNING_SUBLINKS.map((sub) => {
                            const subActive = matches(pathname, sub.href);
                            return (
                              <SheetClose asChild key={sub.href}>
                                <Link
                                  href={sub.href}
                                  aria-current={subActive ? "page" : undefined}
                                  className={cn(linkBase, "ml-6 gap-3 px-3 py-2", linkTone(subActive))}
                                >
                                  <sub.icon className="h-4 w-4" aria-hidden />
                                  {sub.label}
                                </Link>
                              </SheetClose>
                            );
                          })
                        : null}
                    </div>
                  );
                })}
              </div>
            </SheetContent>
          </Sheet>
        </div>
      </div>
    </nav>
  );
}
