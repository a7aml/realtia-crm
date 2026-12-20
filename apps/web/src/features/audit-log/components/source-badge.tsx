import { Bot } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import type { AuditSource } from "../types";

/** Marks an action the AI assistant took for its actor (ai-assistant.md §6). */
export function SourceBadge({ source }: { source: AuditSource }) {
  if (source !== "AI_ASSISTANT") return null;
  return (
    <Badge variant="secondary" className="w-fit">
      <Bot aria-hidden="true" />
      via AI assistant
    </Badge>
  );
}
