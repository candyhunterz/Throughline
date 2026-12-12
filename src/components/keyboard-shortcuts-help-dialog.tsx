"use client"

import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog"

interface KeyboardShortcutsHelpDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
}

interface ShortcutEntry {
  keys: string[]
  description: string
}

const shortcuts: { section: string; items: ShortcutEntry[] }[] = [
  {
    section: "General",
    items: [
      { keys: ["?"], description: "Open keyboard shortcuts help" },
      { keys: ["/", "Ctrl+K", "Cmd+K"], description: "Open search" },
      { keys: ["N"], description: "Open quick log (on Learning)" },
    ],
  },
]

function KeyBadge({ children }: { children: React.ReactNode }) {
  return (
    <span className="bg-muted rounded px-1.5 py-0.5 font-mono text-xs">
      {children}
    </span>
  )
}

export function KeyboardShortcutsHelpDialog({
  open,
  onOpenChange,
}: KeyboardShortcutsHelpDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Keyboard Shortcuts</DialogTitle>
          <DialogDescription>
            Available keyboard shortcuts for quick navigation.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-6">
          {shortcuts.map((group) => (
            <div key={group.section}>
              <h3 className="text-muted-foreground mb-3 text-sm font-medium">
                {group.section}
              </h3>
              <table className="w-full">
                <tbody>
                  {group.items.map((item) => (
                    <tr
                      key={item.description}
                      className="border-border border-b last:border-0"
                    >
                      <td className="py-2 pr-4">
                        <div className="flex items-center gap-1.5">
                          {item.keys.map((key, i) => (
                            <span key={key} className="flex items-center gap-1.5">
                              {i > 0 && (
                                <span className="text-muted-foreground text-xs">
                                  or
                                </span>
                              )}
                              <KeyBadge>{key}</KeyBadge>
                            </span>
                          ))}
                        </div>
                      </td>
                      <td className="text-muted-foreground py-2 text-sm">
                        {item.description}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ))}
        </div>
      </DialogContent>
    </Dialog>
  )
}
