import type {
  ActivityItem,
  DashboardSummary,
  DueTask,
  SalesTarget,
  TodayViewing,
} from "../types";

// Sample data for the dashboard until the API exists. Singapore listings,
// amounts in SGD as decimal strings. Times are placed on today's date.
export const sgd = (amount: string) => ({ amount, currency: "SGD" });

function todayAt(hours: number, minutes = 0): string {
  const date = new Date();
  date.setHours(hours, minutes, 0, 0);
  return date.toISOString();
}

function daysAgoAt(days: number, hours: number, minutes = 0): string {
  const date = new Date();
  date.setDate(date.getDate() - days);
  date.setHours(hours, minutes, 0, 0);
  return date.toISOString();
}

export const MOCK_SUMMARY: DashboardSummary = {
  todayViewings: 3,
  todayTasks: 5,
  kpis: [
    {
      id: "active-deals",
      label: "Active deals",
      value: { kind: "money", money: sgd("14850000.00") },
      detail: "10 active",
      change: { direction: "up", text: "+2 deals vs last month" },
    },
    {
      id: "viewings",
      label: "Viewings this week",
      value: { kind: "count", count: 14, unit: "sessions" },
      detail: "8 completed, 6 upcoming",
      change: { direction: "up", text: "+3 vs last week" },
    },
    {
      id: "new-leads",
      label: "New leads",
      value: { kind: "count", count: 28, unit: "leads" },
      detail: "19 qualified, 9 nurturing",
      change: { direction: "up", text: "+12% vs last month" },
    },
    {
      id: "deals-won",
      label: "Deals won this month",
      value: { kind: "money", money: sgd("4200000.00") },
      detail: "3 closed deals",
      change: { direction: "up", text: "+S$1.1M vs last month" },
    },
  ],
};

export const MOCK_VIEWINGS: TodayViewing[] = [
  {
    id: "v1",
    startsAt: todayAt(10, 30),
    district: "District 09",
    propertyTitle: "The Marq on Paterson Hill #14-02",
    status: "CONFIRMED",
    clientName: "Michael Chen",
    clientNote: "High-net-worth buyer",
    bedrooms: 4,
    sizeSqm: 287,
    price: sgd("14500000.00"),
  },
  {
    id: "v2",
    startsAt: todayAt(14),
    district: "District 01",
    propertyTitle: "Marina Bay Residences #31-05",
    status: "CONFIRMED",
    clientName: "Denise & David Koh",
    clientNote: "Relocating family",
    bedrooms: 3,
    sizeSqm: 184,
    price: sgd("4900000.00"),
  },
  {
    id: "v3",
    startsAt: todayAt(16, 45),
    district: "District 15",
    propertyTitle: "Meyer Mansion #18-08 (East Coast)",
    status: "REQUESTED",
    clientName: "Dr. Julian Aris",
    clientNote: "Investor",
    bedrooms: 2,
    sizeSqm: 82,
    price: sgd("2380000.00"),
  },
];

export const MOCK_TASKS: DueTask[] = [
  {
    id: "t1",
    title: "Send OTP draft for Duo Residences to lawyer Kelvin Wee",
    dueAt: todayAt(11, 30),
    relatedTo: "Duo Residences",
    category: "Contract",
    isUrgent: true,
    isDone: false,
  },
  {
    id: "t2",
    title: "Follow up on counter-offer of S$3.45M with owner Mr. Tan",
    dueAt: todayAt(13),
    relatedTo: "Leedon Green",
    category: "Negotiation",
    isUrgent: false,
    isDone: false,
  },
  {
    id: "t3",
    title: "Prepare viewing checklist and floor plan for Marina Bay Residences",
    dueAt: todayAt(13, 45),
    relatedTo: "Marina Bay Residences #31-05",
    category: "Viewing",
    isUrgent: false,
    isDone: false,
  },
  {
    id: "t4",
    title: "Request bank valuation letter for 4-bedder",
    dueAt: todayAt(16),
    relatedTo: "Amber Park",
    category: "Finance",
    isUrgent: false,
    isDone: false,
  },
  {
    id: "t5",
    title: "Upload signed exclusive agency agreement",
    dueAt: todayAt(18),
    relatedTo: "Nassim Park Residences",
    category: "Document",
    isUrgent: false,
    isDone: false,
  },
];

export const MOCK_ACTIVITY: ActivityItem[] = [
  {
    id: "a1",
    kind: "call",
    title: "Call logged",
    record: "The Marq",
    description:
      "Spoke with owner Mrs. Lee about viewing feedback. Price expectations remain firm at S$2.85M.",
    occurredAt: todayAt(9, 15),
  },
  {
    id: "a2",
    kind: "offer",
    title: "Offer submitted",
    record: "Amber Park #12-03",
    description:
      "Client Rachel Lim submitted an offer of S$1,720,000 with a standard 14-day option window.",
    occurredAt: todayAt(8, 40),
  },
  {
    id: "a3",
    kind: "viewing",
    title: "Viewing completed",
    record: "Wallich Residence",
    description:
      "Viewing with a foreign investor client. Positive feedback; strata inspection report requested.",
    occurredAt: daysAgoAt(1, 17, 20),
  },
  {
    id: "a4",
    kind: "document",
    title: "Document signed",
    record: "Boulevard 88",
    description:
      "Exclusive landlord representation agreement signed for the listing renewal.",
    occurredAt: daysAgoAt(1, 14, 10),
  },
];

export const MOCK_SALES_TARGET: SalesTarget = {
  label: "Q4 sales target",
  closed: sgd("7800000.00"),
  target: sgd("10000000.00"),
  monthly: [
    { month: "May", volume: 1.2 },
    { month: "Jun", volume: 1.6 },
    { month: "Jul", volume: 1.3 },
    { month: "Aug", volume: 2.1 },
    { month: "Sep", volume: 1.9 },
    { month: "Oct", volume: 2.8 },
  ],
};
