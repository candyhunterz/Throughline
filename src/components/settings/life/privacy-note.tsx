import { EyeOff, Lock, ShieldCheck, Users } from "lucide-react";
import { Card } from "@/components/ui/card";

const POINTS = [
  {
    icon: Users,
    text: "Your life records are private to you. They are never shown to friends, in the friend feed or on share links, which only ever show learning.",
  },
  {
    icon: Lock,
    text: "Anything marked private never reaches an agent, whatever permissions its token has. That includes summaries, timelines and the agent context.",
  },
  {
    icon: EyeOff,
    text: "Records marked sensitive reach only tokens you gave the life:sensitive permission.",
  },
  {
    icon: ShieldCheck,
    text: "Agents can report and suggest, but only you can confirm, verify, accept changes, export or delete. Every change keeps a note of who made it.",
  },
];

export function PrivacyNote() {
  return (
    <section id="privacy" aria-labelledby="privacy-heading" className="scroll-mt-20">
      <h2 id="privacy-heading" className="mb-1 font-mono text-lg font-semibold">
        Privacy
      </h2>
      <p className="mb-4 text-sm text-muted-foreground">How your life data is kept.</p>
      <Card className="p-6">
        <ul className="space-y-3 text-sm">
          {POINTS.map(({ icon: Icon, text }) => (
            <li key={text} className="flex gap-3">
              <Icon className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden />
              <span>{text}</span>
            </li>
          ))}
        </ul>
      </Card>
    </section>
  );
}
