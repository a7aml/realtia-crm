"use client";

import { Button } from "@/components/ui/button";

interface ErrorPageProps {
  error: unknown;
  retry: () => void;
}

/** Next.js attaches a digest to server errors; it matches the server log entry. */
function getErrorReference(error: unknown): string | undefined {
  if (typeof error === "object" && error !== null && "digest" in error) {
    return String(error.digest);
  }
  return undefined;
}

export default function ErrorPage({ error, retry }: ErrorPageProps) {
  const reference = getErrorReference(error);

  return (
    <main className="flex flex-1 flex-col items-center justify-center gap-4 p-8 text-center">
      <h1 className="text-2xl font-semibold">Something went wrong</h1>
      <p className="text-muted-foreground">
        Please try again. If the problem continues, contact support.
      </p>
      {reference && (
        <p className="text-sm text-muted-foreground">Reference: {reference}</p>
      )}
      <Button onClick={retry}>Try again</Button>
    </main>
  );
}
