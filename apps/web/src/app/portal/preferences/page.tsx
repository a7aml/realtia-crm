import type { Metadata } from "next";
import { PreferencesView } from "@/features/portal/components/client-pages";

export const metadata: Metadata = { title: "Preferences" };

export default function PreferencesPage() {
  return <PreferencesView />;
}
