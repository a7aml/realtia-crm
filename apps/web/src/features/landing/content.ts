import {
  CalendarDays,
  Download,
  FileSignature,
  FileText,
  Handshake,
  History,
  KeyRound,
  ListChecks,
  type LucideIcon,
  ShieldCheck,
  Users,
} from "lucide-react";

/**
 * Landing page copy. Every claim describes a built feature
 * (docs/business/*.md); nothing here is a promise of future work.
 */

export interface Feature {
  title: string;
  description: string;
  icon: LucideIcon;
}

/** "What Realtia does": the core of the system, one line each. */
export const FEATURES: Feature[] = [
  {
    title: "Clients and owners",
    description:
      "One record per person: contact details, preferences, lead source, notes and the full history of what happened.",
    icon: Users,
  },
  {
    title: "Properties and listings",
    description:
      "Listings for sale or rent with photos, facts and status. Available ones appear on the public listings page.",
    icon: KeyRound,
  },
  {
    title: "Deals pipeline",
    description:
      "Every deal on one board, from first contact to signed contract. Drag a deal to move it to the next stage.",
    icon: Handshake,
  },
  {
    title: "Viewings calendar",
    description:
      "Day, week and month views. Clients request a time, agents confirm it, and everyone sees the same schedule.",
    icon: CalendarDays,
  },
  {
    title: "Offers and contracts",
    description:
      "Offers and counter-offers with their status, then the contract with its dates and the signed PDF.",
    icon: FileSignature,
  },
  {
    title: "Tasks and follow-ups",
    description:
      "Follow-ups grouped by when they are due, linked to the client, owner, property or deal they are about.",
    icon: ListChecks,
  },
];

export interface AudienceSection {
  id: string;
  eyebrow: string;
  title: string;
  description: string;
  points: string[];
  image: { src: string; alt: string };
}

export const AUDIENCE_SECTIONS: AudienceSection[] = [
  {
    id: "agents",
    eyebrow: "For agents",
    title: "Your whole day in one place",
    description:
      "Clients, listings, viewings and deals are linked, so the next step is always one click away.",
    points: [
      "A dashboard with today's viewings, tasks due and your pipeline",
      "Move a viewing by dragging it to a new time, with a confirm step",
      "Record offers, counter-offers and the contract on the deal",
      "Log calls, meetings and notes on any record",
      "Message clients and owners inside Realtia",
      "Search clients, owners, properties and deals from anywhere",
    ],
    image: {
      src: "/landing/admin-viewings.webp",
      alt: "The viewings calendar in month view, with viewings on several days.",
    },
  },
  {
    id: "clients",
    eyebrow: "For clients",
    title: "Find a home with your agent",
    description:
      "Buyers and renters see their own viewings, deals and documents, and talk to their agent directly.",
    points: [
      "Browse listings by price, type, bedrooms and district",
      "Save homes and see new ones that match your preferences",
      "Request a viewing, or cancel one with a reason",
      "Follow your deals: offers, their status and the contract",
      "Upload your documents and download your signed contract",
      "Message your agent and get notified of changes",
    ],
    image: {
      src: "/landing/client-portal.webp",
      alt: "The client portal home: the client's agent, upcoming viewings, saved homes and open deals.",
    },
  },
  {
    id: "owners",
    eyebrow: "For owners",
    title: "Know what is happening with your property",
    description:
      "Sellers and landlords follow their listings without calling for updates.",
    points: [
      "See each property's status, viewings and open deals",
      "Follow offers and the contract's status",
      "Find the documents about your properties in one place",
      "Message your agent and get notified of changes",
      "The buyer or tenant is shown only as Buyer or Tenant",
    ],
    image: {
      src: "/landing/owner-portal.webp",
      alt: "The owner portal home: the owner's agent and three properties with their status.",
    },
  },
  {
    id: "agency",
    eyebrow: "For the agency",
    title: "Run the agency with real numbers",
    description:
      "Admins see revenue, pipeline and each agent's performance, and keep the work moving when people change.",
    points: [
      "Revenue, win rate and pipeline by stage, per agent or for everyone",
      "Create agents with their commission rates, or suspend them",
      "Reassign an agent's clients, owners, listings and deals",
      "Approve commissions and record payments",
      "Reports with CSV export, and lead sources to see what works",
      "An audit log of every important change",
    ],
    image: {
      src: "/landing/admin-dashboard.webp",
      alt: "The admin dashboard: revenue, pipeline value, win rate, a revenue trend chart and pipeline by stage.",
    },
  },
];

export interface Step {
  title: string;
  description: string;
}

export const STEPS: Step[] = [
  {
    title: "The agency adds its agents",
    description:
      "An admin creates each agent's account and sets their commission rates.",
  },
  {
    title: "Clients and owners sign up",
    description:
      "Anyone can create a client or owner account. Browsing listings needs no account at all.",
  },
  {
    title: "Everyone works from the same records",
    description:
      "Each client or owner is linked to their agent. A change made by one side shows to the other at once.",
  },
];

export const PRIVACY: Feature[] = [
  {
    title: "Each person sees only their own data",
    description:
      "Clients never see other clients or owners. Owners never see who the buyer or tenant is. Agents see their own work.",
    icon: ShieldCheck,
  },
  {
    title: "Private documents",
    description:
      "Signed contracts and documents are private files, opened through links that expire after a few minutes.",
    icon: FileText,
  },
  {
    title: "Your data, on request",
    description:
      "Clients and owners download a copy of their data from their account. Erasure requests are handled by the agency.",
    icon: Download,
  },
  {
    title: "A record of every change",
    description:
      "Important changes are written to an audit log: who did what, and when.",
    icon: History,
  },
];

export interface Question {
  question: string;
  answer: string;
}

export const QUESTIONS: Question[] = [
  {
    question: "Can I look at homes without an account?",
    answer:
      "Yes. The listings page is public. You need an account to save a home or request a viewing.",
  },
  {
    question: "How do I get an agent account?",
    answer:
      "Agent accounts are created by the agency's admin. Ask your agency, then sign in with the account it created for you.",
  },
  {
    question: "I signed up as an owner. Why don't I see my properties yet?",
    answer:
      "Your agent links your account to your owner record. Until then you'll see a short note, and your properties appear as soon as it's linked.",
  },
  {
    question: "Who is my agent?",
    answer:
      "Your agent is shown on your portal home, with their email and phone, and you can message them from there.",
  },
  {
    question: "Can an owner see who is buying or renting?",
    answer:
      "No. On the owner's side the other party is shown only as Buyer or Tenant.",
  },
  {
    question: "How do I get a copy of my data?",
    answer:
      "Open your Account page and choose Download my data. The file is ready in about a minute and can be downloaded for 7 days.",
  },
  {
    question: "Does Realtia send emails or text messages?",
    answer:
      "No. Messages and notifications stay inside Realtia, so you'll find everything in one place.",
  },
];

export const NAV_LINKS = [
  { href: "#features", label: "Features" },
  { href: "#agents", label: "Agents" },
  { href: "#clients", label: "Clients" },
  { href: "#owners", label: "Owners" },
  { href: "#questions", label: "Questions" },
];
