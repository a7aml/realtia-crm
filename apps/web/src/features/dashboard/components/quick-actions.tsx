import type { LucideIcon } from "lucide-react";
import { Calculator, ChevronRight, FileText, Share2 } from "lucide-react";
import { UnavailableAction } from "@/components/unavailable-action";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

interface QuickAction {
  label: string;
  icon: LucideIcon;
}

const QUICK_ACTIONS: QuickAction[] = [
  { label: "Draft CEA commission form", icon: FileText },
  { label: "Share e-brochure with client", icon: Share2 },
  { label: "Calculate BSD / ABSD", icon: Calculator },
];

/** Shortcuts to common agent tasks. Each opens its feature once it exists. */
export function QuickActions() {
  return (
    <Card>
      <CardHeader>
        <CardTitle>Quick actions</CardTitle>
      </CardHeader>
      <CardContent>
        <ul className="flex flex-col gap-2">
          {QUICK_ACTIONS.map(({ label, icon: Icon }) => (
            <li key={label}>
              <UnavailableAction>
                <Button variant="outline" className="w-full justify-start">
                  <Icon aria-hidden="true" />
                  <span className="truncate">{label}</span>
                  <ChevronRight className="ml-auto" aria-hidden="true" />
                </Button>
              </UnavailableAction>
            </li>
          ))}
        </ul>
      </CardContent>
    </Card>
  );
}
