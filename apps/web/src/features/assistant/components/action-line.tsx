import { CircleCheck, CircleX, Search } from "lucide-react";
import Link from "next/link";
import type { ActionRecordType, AssistantAction } from "../types";

/** What each tool did, in the agent's words (ai-assistant.md §2). */
const DONE: Record<string, string> = {
  get_my_day: "Read your day",
  find_records: "Looked up your records",
  book_viewing: "Viewing booked",
  create_task: "Task created",
  log_note: "Note logged",
  change_deal_stage: "Deal stage changed",
};

const RECORD_LINK: Record<ActionRecordType, (id: string) => string> = {
  client: (id) => `/clients/${id}`,
  owner: (id) => `/owners/${id}`,
  property: (id) => `/properties/${id}`,
  deal: (id) => `/deals/${id}`,
  viewing: () => "/viewings",
  task: () => "/tasks",
};

const RECORD_LABEL: Record<ActionRecordType, string> = {
  client: "Open client",
  owner: "Open owner",
  property: "Open listing",
  deal: "Open deal",
  viewing: "Open viewings",
  task: "Open tasks",
};

const LOOKUPS = new Set(["get_my_day", "find_records"]);

interface ActionLineProps {
  action: AssistantAction;
  /** The outcome sentence of a confirmed or cancelled card. */
  text: string | null;
  /** Links leave the panel; the admin's read-only view shows none. */
  linkable: boolean;
  onNavigate?: () => void;
}

/** One line per tool run: what happened, or why it was refused. */
export function ActionLine({
  action,
  text,
  linkable,
  onNavigate,
}: ActionLineProps) {
  const label = text ?? DONE[action.tool] ?? action.tool;
  const Icon = !action.ok
    ? CircleX
    : LOOKUPS.has(action.tool)
      ? Search
      : CircleCheck;
  return (
    <div className="flex items-start gap-2 text-sm text-muted-foreground">
      <Icon
        className={
          action.ok
            ? "mt-0.5 size-4 shrink-0"
            : "mt-0.5 size-4 shrink-0 text-destructive"
        }
        aria-hidden="true"
      />
      <p className="min-w-0 flex-1">
        <span className={action.ok ? undefined : "text-foreground"}>
          {action.ok ? label : `Not done: ${action.error ?? "refused"}`}
        </span>
        {action.ok && action.record && linkable && (
          <>
            {" · "}
            <Link
              href={RECORD_LINK[action.record.type](action.record.id)}
              onClick={onNavigate}
              className="font-medium text-primary underline-offset-4 hover:underline focus-visible:underline"
            >
              {RECORD_LABEL[action.record.type]}
            </Link>
          </>
        )}
      </p>
    </div>
  );
}
