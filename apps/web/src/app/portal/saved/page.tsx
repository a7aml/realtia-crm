import type { Metadata } from "next";
import { SavedView } from "@/features/portal/components/client-pages";

export const metadata: Metadata = { title: "Saved homes" };

export default function SavedPage() {
  return <SavedView />;
}
