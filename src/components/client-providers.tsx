"use client";

import { TimerProvider } from "@/contexts/timer-context";
import { TimerFab } from "@/components/study-timer/timer-fab";
import { KeyboardShortcutsProvider } from "@/components/keyboard-shortcuts-provider";
import { CommandPalette } from "@/components/command-palette";
import { ServiceWorkerRegistration } from "@/components/service-worker-registration";

export function ClientProviders() {
  return (
    <TimerProvider>
      <KeyboardShortcutsProvider>
        <TimerFab />
        <CommandPalette />
        <ServiceWorkerRegistration />
      </KeyboardShortcutsProvider>
    </TimerProvider>
  );
}
