"use client";

import { Check, Copy, TriangleAlert } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

const COPIED_RESET_MS = 2000;

interface TemporaryPasswordDialogProps {
  /** Null closes the dialog; the password is then gone from the page. */
  password: string | null;
  agentName: string;
  onClose: () => void;
}

/**
 * Shows a temporary password exactly once (docs/business/admin.md §3.1).
 * It lives only in component state and disappears when the dialog closes.
 */
export function TemporaryPasswordDialog({
  password,
  agentName,
  onClose,
}: TemporaryPasswordDialogProps) {
  const [copied, setCopied] = useState(false);

  async function copy() {
    if (!password) return;
    await navigator.clipboard.writeText(password);
    setCopied(true);
    setTimeout(() => setCopied(false), COPIED_RESET_MS);
  }

  return (
    <Dialog
      open={password !== null}
      onOpenChange={(open) => {
        if (!open) {
          setCopied(false);
          onClose();
        }
      }}
    >
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Temporary password for {agentName}</DialogTitle>
          <DialogDescription>
            Give it to {agentName} in person or over a secure channel. They must
            choose a new password when they first sign in.
          </DialogDescription>
        </DialogHeader>
        <div className="flex items-center gap-2">
          <code
            className="flex h-10 min-w-0 flex-1 items-center overflow-x-auto rounded-md border bg-muted px-3 font-mono text-sm"
            aria-label="Temporary password"
          >
            {password}
          </code>
          <Button variant="outline" onClick={() => void copy()}>
            {copied ? (
              <Check aria-hidden="true" />
            ) : (
              <Copy aria-hidden="true" />
            )}
            {copied ? "Copied" : "Copy"}
          </Button>
        </div>
        <p className="flex items-start gap-2 text-sm text-muted-foreground">
          <TriangleAlert
            className="mt-0.5 size-4 shrink-0 text-status-warning-foreground"
            aria-hidden="true"
          />
          This is the only time it is shown. If it is lost, reset the password
          again.
        </p>
        <DialogFooter>
          <Button onClick={onClose}>I have saved it</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
