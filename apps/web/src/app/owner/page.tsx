import type { Metadata } from "next";
import { OwnerHomeView } from "@/features/owner-portal/components/owner-pages";

export const metadata: Metadata = { title: "Home" };

export default function OwnerHomePage() {
  return <OwnerHomeView />;
}
