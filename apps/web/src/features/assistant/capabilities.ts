import {
  CalendarClock,
  CalendarPlus,
  type LucideIcon,
  NotebookPen,
  Search,
  SquareCheckBig,
  Workflow,
} from "lucide-react";

export interface Capability {
  icon: LucideIcon;
  title: string;
  description: string;
  examples: string[];
}

/** What the assistant can do today (ai-assistant.md §2), with examples. */
export const CAPABILITIES: Capability[] = [
  {
    icon: CalendarClock,
    title: "Read your day",
    description: "Today's viewings and your open tasks due today or overdue.",
    examples: ["What's on my schedule today?", "Read me my day"],
  },
  {
    icon: Search,
    title: "Find your records",
    description:
      "Your clients, owners, listings and deals by name. If a name is spelled differently, it asks you which one you meant.",
    examples: ["Find Chloe Ang", "Show my listings in Punggol"],
  },
  {
    icon: CalendarPlus,
    title: "Book viewings",
    description: "For one of your clients at a listing, in agency time.",
    examples: [
      "Book a viewing for Marcus Lee at the Holland Village corner townhouse tomorrow at 3pm",
    ],
  },
  {
    icon: SquareCheckBig,
    title: "Create tasks",
    description:
      "With a due time and priority, linked to a record if you say one.",
    examples: [
      "Remind me to call the bank tomorrow at 10am",
      "Add a high priority task to send Wei Jie Ong the revised offer on Monday at 9am",
    ],
  },
  {
    icon: NotebookPen,
    title: "Log notes",
    description: "On a client, owner, listing or deal.",
    examples: ["Add a note on Chloe Ang: she prefers a high floor"],
  },
  {
    icon: Workflow,
    title: "Change deal stages",
    description:
      "Forward, back with a note, lost with a reason, or reopened. You confirm before it changes.",
    examples: ["Benjamin Goh lost the Serangoon deal because of financing"],
  },
];

/** Short tips shown beside the floating button. */
export const HINTS = [
  "Tap to speak: \u201cRead me my day\u201d",
  "Tap to speak: \u201cRemind me to call the bank tomorrow at 10am\u201d",
  "Tap to speak: \u201cAdd a note on a client\u201d",
  "Tap to speak: \u201cBook a viewing tomorrow at 3pm\u201d",
];
