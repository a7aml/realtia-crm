import type { Metadata } from "next";
import { Suspense } from "react";
import { MessagesRoute } from "@/features/messages/components/messages-route";

export const metadata: Metadata = {
  title: "Messages",
  robots: { index: false, follow: false },
};

/** One address for agents and portal users (messages.md §3). */
export default function MessagesPage() {
  return (
    <Suspense>
      <MessagesRoute />
    </Suspense>
  );
}
