"use client"

import { useCallback, useMemo, useState } from "react"
import {
  useKeyboardShortcuts,
  type KeyboardShortcut,
} from "@/hooks/use-keyboard-shortcuts"
import { KeyboardShortcutsHelpDialog } from "@/components/keyboard-shortcuts-help-dialog"

export function KeyboardShortcutsProvider({
  children,
}: {
  children: React.ReactNode
}) {
  const [helpOpen, setHelpOpen] = useState(false)

  const openHelp = useCallback(() => {
    setHelpOpen(true)
  }, [])

  const openCommandPalette = useCallback(() => {
    window.dispatchEvent(new CustomEvent("open-command-palette"))
  }, [])

  const openQuickLog = useCallback(() => {
    window.dispatchEvent(new CustomEvent("open-quick-log"))
  }, [])

  const shortcuts: KeyboardShortcut[] = useMemo(
    () => [
      {
        key: "?",
        shift: true,
        handler: openHelp,
      },
      {
        key: "/",
        handler: openCommandPalette,
      },
      {
        key: "k",
        ctrl: true,
        handler: openCommandPalette,
      },
      {
        key: "k",
        meta: true,
        handler: openCommandPalette,
      },
      {
        key: "n",
        handler: openQuickLog,
      },
    ],
    [openHelp, openCommandPalette, openQuickLog]
  )

  useKeyboardShortcuts(shortcuts)

  return (
    <>
      {children}
      <KeyboardShortcutsHelpDialog open={helpOpen} onOpenChange={setHelpOpen} />
    </>
  )
}
