"use client";

import { ShieldCheck } from "lucide-react";
import { useRouter } from "next/navigation";
import { toast } from "@/lib/toast";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useCreatePrivacyRequest } from "../api";
import { describePrivacyError } from "../error-messages";
import {
  PRIVACY_BASE,
  type PrivacyKind,
  type PrivacyRecordType,
} from "../types";

/**
 * pdpa.md §2–3: "Data request" on the admin's client and owner pages, for
 * someone who asks by phone or email. Opens the new request.
 */
export function DataRequestMenu({
  recordType,
  recordId,
}: {
  recordType: PrivacyRecordType;
  recordId: string;
}) {
  const router = useRouter();
  const create = useCreatePrivacyRequest();
  const start = (kind: PrivacyKind) =>
    create.mutate(
      { kind, recordType, recordId },
      {
        onSuccess: (request) => {
          toast.success(
            kind === "ACCESS"
              ? "Preparing the copy of their data"
              : "Erasure request recorded",
          );
          router.push(`${PRIVACY_BASE}/${request.id}`);
        },
        onError: (error) => toast.error(describePrivacyError(error).message),
      },
    );
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={<Button variant="outline" disabled={create.isPending} />}
      >
        <ShieldCheck aria-hidden="true" />
        Data request
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuItem onClick={() => start("ACCESS")}>
          Copy of data
        </DropdownMenuItem>
        <DropdownMenuItem
          className="text-destructive"
          onClick={() => start("ERASURE")}
        >
          Erase
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
