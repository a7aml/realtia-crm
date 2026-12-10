import type { Metadata } from "next";
import { LandingPage } from "@/features/landing/components/landing-page";

export const metadata: Metadata = {
  title: {
    absolute: "Realtia · Real estate CRM for agents, clients and owners",
  },
  description:
    "Listings, viewings, deals, offers and contracts in one place. Agents run their day, clients follow their search and owners follow their property.",
};

export default function HomePage() {
  return <LandingPage />;
}
