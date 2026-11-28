"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { ReassignSheet } from "./reassign-sheet";

/**
 * Admin lists (reassignment.md §5): the picked clients or owners, with
 * "Reassign" opening the reassign sheet on them.
 */
export function ReassignSelectionBar({
  kind,
  ids,
  onClear,
}: {
  kind: "client" | "owner";
  ids: string[];
  onClear: () => void;
}) {
  const [open, setOpen] = useState(false);
  const noun = kind === "client" ? "client" : "owner";
  const label = `${ids.length} ${noun}${ids.length === 1 ? "" : "s"}`;
  return (
    <div
      role="region"
      aria-label={`Selected ${noun}s`}
      className="flex flex-wrap items-center gap-3 rounded-lg bg-muted px-4 py-2"
    >
      <span className="text-sm font-medium">{label} selected</span>
      <Button variant="outline" onClick={() => setOpen(true)}>
        Reassign
      </Button>
      <Button variant="ghost" onClick={onClear}>
        Clear selection
      </Button>
      <ReassignSheet
        open={open}
        onOpenChange={(next) => {
          setOpen(next);
          if (!next) onClear();
        }}
        request={{
          mode: "SELECTED",
          clientIds: kind === "client" ? ids : [],
          ownerIds: kind === "owner" ? ids : [],
        }}
        title={`Reassign ${label}`}
        description={
          kind === "client"
            ? "Their open deals, upcoming viewings and open tasks move with them."
            : "Their properties and open tasks move with them. Deals on those properties stay with the clients' agents."
        }
      />
    </div>
  );
}
